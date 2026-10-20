/**
 * hidrometer.ts -- Ingestão de leituras de hidrômetro no Firestore.
 *
 * Dois caminhos, mesmo resultado (coleção `hidrometer_reading` + campos
 * `lastReading*` em `esp32_reader/{id}`):
 *
 *  1) receiveHidrometerReading  -- recebe a LEITURA já pronta (JSON).
 *     Usado pelo servidor Python local (agroflow_AIHidrometro/server/app.py).
 *
 *  2) receiveHidrometerImage    -- recebe a FOTO (JPEG cru) e roda a IA aqui
 *     mesmo, com onnxruntime-node. Não precisa de servidor Python.
 *     É o que o ESP32-CAM chama direto (HTTPS).
 *
 * Autenticação do dispositivo:
 *  - receiveHidrometerImage: header  X-Reader-Id  +  X-Reader-Key
 *    (a chave é gerada na página "Leitores" do AgroFlow e gravada em
 *     esp32_reader/{id}.deviceKey). O IP não serve indo direto pra nuvem
 *     porque a function só enxerga o IP público do roteador (NAT).
 *  - receiveHidrometerReading: mantém a checagem por IP (readerIp) + o
 *    header opcional X-Ingest-Key, porque quem chama é o servidor local.
 */
import { onRequest } from "firebase-functions/v2/https";
import {
    getFirestore,
    FieldValue,
    Timestamp,
    type DocumentReference,
} from "firebase-admin/firestore";
import * as fs from "fs";
import * as path from "path";
import * as crypto from "crypto";
import jpeg from "jpeg-js";
import type * as Ort from "onnxruntime-node";

// ---------------------------------------------------------------------------
// Modelo + configuração (carregados 1x por instância)
// ---------------------------------------------------------------------------
const ASSETS = path.join(__dirname, "..", "assets");
const META = JSON.parse(fs.readFileSync(path.join(ASSETS, "meta.json"), "utf8"));
const LAYOUT = JSON.parse(fs.readFileSync(path.join(ASSETS, "regions.json"), "utf8"));

const S: number = META.input_size ?? 32;            // lado da janela do dígito
const MEAN: number = META.norm_mean ?? 0.45;
const SD: number = META.norm_std ?? 0.25;
const ENHANCE = process.env.HIDRO_ENHANCE === "1";  // realce (min-max) por janela

// onnxruntime-node é carregado sob demanda (o require é pesado; no load do
// módulo estouraria o timeout de análise das Functions).
let _ort: typeof Ort | null = null;
function ort(): typeof Ort {
    if (!_ort) _ort = require("onnxruntime-node");
    return _ort as typeof Ort;
}

let _sessionP: Promise<Ort.InferenceSession> | null = null;
function getSession(): Promise<Ort.InferenceSession> {
    if (!_sessionP) {
        _sessionP = ort().InferenceSession.create(
            path.join(ASSETS, "digitnet_hidrometro.onnx"),
            { executionProviders: ["cpu"], graphOptimizationLevel: "all" }
        );
    }
    return _sessionP;
}

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------
/** 192.168.0.55 -> 192_168_0_55 (id de documento Firestore) */
function ipToDocId(ip: string): string {
    return String(ip || "").trim().replace(/[.:]/g, "_");
}

/** "01234,5" ou "1234.5" -> 1234.5 */
function parseReading(reading: string): number | null {
    const n = Number(String(reading ?? "").replace(",", "."));
    return Number.isFinite(n) ? n : null;
}

function timingSafeEqualStr(a: string, b: string): boolean {
    const ba = Buffer.from(String(a));
    const bb = Buffer.from(String(b));
    if (ba.length !== bb.length) return false;
    return crypto.timingSafeEqual(ba, bb);
}

// ---------------------------------------------------------------------------
// Pré-processamento (JPEG -> tensor float32 [N,1,S,S]), tudo em JS puro
// ---------------------------------------------------------------------------
function decodeGray(buf: Buffer): { gray: Uint8ClampedArray; width: number; height: number } {
    const img = jpeg.decode(buf, { useTArray: true, formatAsRGBA: true });
    const { data, width, height } = img;
    const gray = new Uint8ClampedArray(width * height);
    for (let i = 0, j = 0; j < gray.length; i += 4, j++) {
        // luminância (mesma fórmula que PIL "L")
        gray[j] = (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) | 0;
    }
    return { gray, width, height };
}

/** Recorta (left,top,cw,ch) da imagem cinza e redimensiona p/ SxS (bilinear, estilo PIL). */
function cropResize(
    gray: Uint8ClampedArray, W: number, H: number,
    left: number, top: number, cw: number, ch: number
): Float32Array {
    const out = new Float32Array(S * S);
    for (let oy = 0; oy < S; oy++) {
        let fy = top + (oy + 0.5) * (ch / S) - 0.5;
        let y0 = Math.floor(fy);
        const wy = fy - y0;
        y0 = Math.max(0, Math.min(y0, H - 1));
        const y1 = Math.max(0, Math.min(y0 + 1, H - 1));
        for (let ox = 0; ox < S; ox++) {
            let fx = left + (ox + 0.5) * (cw / S) - 0.5;
            let x0 = Math.floor(fx);
            const wx = fx - x0;
            x0 = Math.max(0, Math.min(x0, W - 1));
            const x1 = Math.max(0, Math.min(x0 + 1, W - 1));
            const a = gray[y0 * W + x0], b = gray[y0 * W + x1];
            const c = gray[y1 * W + x0], d = gray[y1 * W + x1];
            const t = a + (b - a) * wx;
            const u = c + (d - c) * wx;
            out[oy * S + ox] = t + (u - t) * wy;
        }
    }
    if (ENHANCE) {
        let mn = 255, mx = 0;
        for (const v of out) { if (v < mn) mn = v; if (v > mx) mx = v; }
        const span = mx - mn || 1;
        for (let i = 0; i < out.length; i++) out[i] = ((out[i] - mn) * 255) / span;
    }
    return out;
}

/** JPEG -> Float32Array [N*1*S*S] normalizado, N = nº de dígitos do layout. */
function preprocess(jpegBuf: Buffer): { batch: Float32Array; n: number } {
    const { gray, width: W, height: H } = decodeGray(jpegBuf);
    const [refW, refH] = LAYOUT.image_size;
    const sx = W / refW, sy = H / refH;
    const digits = LAYOUT.digits as Array<{ x: number; y: number; w: number; h: number }>;
    const n = digits.length;
    const batch = new Float32Array(n * S * S);

    for (let i = 0; i < n; i++) {
        const d = digits[i];
        let left = Math.round(d.x * sx);
        let top = Math.round(d.y * sy);
        let cw = Math.round(d.w * sx);
        let ch = Math.round(d.h * sy);
        left = Math.max(0, Math.min(left, W - 1));
        top = Math.max(0, Math.min(top, H - 1));
        cw = Math.max(1, Math.min(cw, W - left));
        ch = Math.max(1, Math.min(ch, H - top));
        const win = cropResize(gray, W, H, left, top, cw, ch);
        for (let p = 0; p < S * S; p++) {
            batch[i * S * S + p] = (win[p] / 255 - MEAN) / SD;
        }
    }
    return { batch, n };
}

// ---------------------------------------------------------------------------
// Inferência
// ---------------------------------------------------------------------------
function softmaxArgmax(row: Float32Array): { idx: number; conf: number } {
    let mx = -Infinity;
    for (const v of row) if (v > mx) mx = v;
    let sum = 0;
    const ex = new Float32Array(row.length);
    for (let k = 0; k < row.length; k++) { ex[k] = Math.exp(row[k] - mx); sum += ex[k]; }
    let bi = 0;
    for (let k = 1; k < ex.length; k++) if (ex[k] > ex[bi]) bi = k;
    return { idx: bi, conf: ex[bi] / sum };
}

function assembleReading(digits: number[]): string {
    const ints: string[] = [];
    const decs: string[] = [];
    (LAYOUT.digits as Array<{ decimal?: boolean }>).forEach((d, i) => {
        (d.decimal ? decs : ints).push(String(digits[i] ?? 0));
    });
    return ints.join("") + (decs.length ? "," + decs.join("") : "");
}

export interface AiResult {
    leitura: string;
    digitos: number[];
    confiancas: number[];
    confiancaMin: number;
}

export async function runModel(jpegBuf: Buffer): Promise<AiResult> {
    const { batch, n } = preprocess(jpegBuf);
    const session = await getSession();
    const inName = session.inputNames[0];
    const outName = session.outputNames[0];
    const input = new (ort().Tensor)("float32", batch, [n, 1, S, S]);
    const result = await session.run({ [inName]: input });
    const logits = result[outName].data as Float32Array; // [n*10]
    const nc = logits.length / n;

    const digitos: number[] = [];
    const confiancas: number[] = [];
    for (let i = 0; i < n; i++) {
        const { idx, conf } = softmaxArgmax(logits.subarray(i * nc, i * nc + nc) as Float32Array);
        digitos.push(idx);
        confiancas.push(Math.round(conf * 1e4) / 1e4);
    }
    return {
        leitura: assembleReading(digitos),
        digitos,
        confiancas,
        confiancaMin: confiancas.length ? Math.min(...confiancas) : 0,
    };
}

// ---------------------------------------------------------------------------
// Escrita compartilhada no Firestore
// ---------------------------------------------------------------------------
const CONF_MIN = Number(process.env.HIDRO_CONF_MIN || "0.8");

/**
 * Por que a foto foi tirada (header X-Reader-Event, vindo da central):
 *  - periodico         -> foto de rotina (1x por hora)
 *  - inicio_irrigacao  -> no momento em que a regagem começou
 *  - fim_irrigacao     -> no momento em que a regagem terminou
 * O par inicio/fim de uma mesma regagem tem o mesmo X-Irrigation-Run; a
 * diferença entre as duas leituras dá os litros gastos naquela regagem.
 */
export type ReadingEvent = "periodico" | "inicio_irrigacao" | "fim_irrigacao";

function parseEvent(v: string | undefined): ReadingEvent {
    return v === "inicio_irrigacao" || v === "fim_irrigacao" ? v : "periodico";
}

/** Hora da captura enviada pela central (unix s). Fotos guardadas no SD chegam atrasadas. */
function parseCapturedAt(v: string | undefined): Timestamp {
    const s = Number(v);
    return Number.isFinite(s) && s > 1700000000 ? Timestamp.fromMillis(s * 1000) : Timestamp.now();
}

/**
 * Se a regagem `runId` já tem as duas fotos (início e fim), grava na foto do
 * fim quantos litros ela gastou. Funciona em qualquer ordem de chegada.
 */
async function linkIrrigationRun(
    readerRef: DocumentReference,
    readerId: string,
    runId: string
): Promise<number | null> {
    const db = getFirestore();
    const snap = await db
        .collection("hidrometer_reading")
        .where("readerId", "==", readerId)
        .where("irrigationRunId", "==", runId)
        .get();
    const inicio = snap.docs.find((d) => d.get("event") === "inicio_irrigacao");
    const fim = snap.docs.find((d) => d.get("event") === "fim_irrigacao");
    if (!inicio || !fim) return null;

    const v0 = inicio.get("readingValue");
    const v1 = fim.get("readingValue");
    if (typeof v0 !== "number" || typeof v1 !== "number" || v1 < v0) return null;

    const litros = Math.round((v1 - v0) * 1000 * 10) / 10; // leitura em m³ -> litros
    const t0 = (inicio.get("capturedAt") as Timestamp)?.toMillis?.() ?? 0;
    const t1 = (fim.get("capturedAt") as Timestamp)?.toMillis?.() ?? 0;
    const minutos = t0 && t1 && t1 >= t0 ? Math.round((t1 - t0) / 60000) : null;

    await fim.ref.set(
        { irrigationLiters: litros, irrigationMinutes: minutos, irrigationStartReadingId: inicio.id },
        { merge: true }
    );
    await readerRef.set(
        { lastIrrigationLiters: litros, lastIrrigationMinutes: minutos, lastIrrigationAt: fim.get("capturedAt") },
        { merge: true }
    );
    return litros;
}

async function writeReading(
    readerRef: DocumentReference,
    reader: Record<string, any>,
    p: {
        readingStr: string;
        digits: number[];
        confidence: number | null;
        alert: boolean;
        capturedAt: Timestamp | FieldValue;
        source: "image" | "python-server";
        readerIp?: string | null;
        readerMac?: string | null;
        plantationId?: string | null;
        confiancas?: number[] | null;
        event?: ReadingEvent;
        irrigationRunId?: string | null;
        centralId?: string | null;
    }
): Promise<{ id: string; readingValue: number | null; consumption: number | null }> {
    const db = getFirestore();
    const now = FieldValue.serverTimestamp();
    const readingValue = parseReading(p.readingStr);

    const readingDoc = {
        userId: reader.userId,
        readerId: reader.readerId ?? null,
        readerIp: p.readerIp ?? reader.ipAddress ?? null,
        readerMac: p.readerMac ?? null,
        plantationId: p.plantationId ?? reader.plantationId ?? null,
        irrigationId: reader.irrigationId ?? null,
        reading: p.readingStr,
        readingValue,
        digits: p.digits,
        confidences: p.confiancas ?? null,
        confidence: p.confidence,
        alert: p.alert,
        source: p.source,
        event: p.event ?? "periodico",
        irrigationRunId: p.irrigationRunId ?? null,
        centralId: p.centralId ?? null,
        capturedAt: p.capturedAt,
        createdAt: now,
    };
    const ref = await db.collection("hidrometer_reading").add(readingDoc);

    // Foto antiga (guardada no SD da central e enviada depois) não pode
    // sobrescrever a "última leitura" nem gerar consumo negativo.
    const novaMs = p.capturedAt instanceof Timestamp ? p.capturedAt.toMillis() : Date.now();
    const ultimaMs = (reader.lastReadingAt as Timestamp | undefined)?.toMillis?.() ?? 0;
    if (novaMs < ultimaMs) {
        return { id: ref.id, readingValue, consumption: null };
    }

    let consumption: number | null = null;
    if (readingValue != null && typeof reader.lastReadingValue === "number") {
        const diff = readingValue - reader.lastReadingValue;
        if (diff >= 0) consumption = diff;
    }

    await readerRef.set(
        {
            lastReading: p.readingStr,
            lastReadingValue: readingValue,
            lastReadingConfidence: p.confidence,
            lastReadingAt: p.capturedAt,
            lastConsumption: consumption,
            updatedAt: now,
        },
        { merge: true }
    );

    return { id: ref.id, readingValue, consumption };
}

// ---------------------------------------------------------------------------
// 1) receiveHidrometerImage  -- FOTO -> IA aqui mesmo -> Firestore
// ---------------------------------------------------------------------------
export const receiveHidrometerImage = onRequest(
    { region: "southamerica-east1", memory: "512MiB", timeoutSeconds: 60, maxInstances: 5 },
    async (req, res): Promise<any> => {
        if (req.method === "GET") {
            return res.status(200).json({
                status: "ok",
                model: "digitnet_hidrometro.onnx",
                digits: LAYOUT.digits.length,
                inputSize: S,
            });
        }
        if (req.method !== "POST") {
            return res.status(405).json({ error: "use POST com o JPEG no corpo (image/jpeg)" });
        }

        const readerId = String(req.get("X-Reader-Id") || "").trim();
        const readerKey = String(req.get("X-Reader-Key") || "").trim();
        if (!readerKey) {
            return res.status(401).json({ error: "falta o header X-Reader-Key" });
        }

        const db = getFirestore();
        try {
            // A chave (48 hex aleatórios) identifica E autentica o leitor.
            const q = await db
                .collection("esp32_reader")
                .where("deviceKey", "==", readerKey)
                .limit(1)
                .get();
            if (q.empty) {
                return res.status(403).json({ error: "chave inválida" });
            }
            const snap = q.docs[0];
            const reader = snap.data() as Record<string, any>;
            // defesa extra: se o firmware mandou X-Reader-Id, tem que bater
            if (readerId && reader.readerId && !timingSafeEqualStr(reader.readerId, readerId)) {
                return res.status(403).json({ error: "readerId não confere com a chave" });
            }
            if (reader.isActive === false) {
                return res.status(403).json({ error: "leitor inativo", readerId: reader.readerId });
            }
            if (reader.deletedAt) {
                return res.status(403).json({ error: "leitor na lixeira", readerId: reader.readerId });
            }

            const buf: Buffer | undefined = (req as any).rawBody ??
                (Buffer.isBuffer(req.body) ? req.body : undefined);
            if (!buf || buf.length < 100) {
                return res.status(400).json({ error: "corpo vazio: envie o JPEG cru com Content-Type image/jpeg" });
            }

            const ai = await runModel(buf);
            const alert = ai.confiancaMin < CONF_MIN;
            const capturedAt = parseCapturedAt(req.get("X-Captured-At"));
            const event = parseEvent(req.get("X-Reader-Event"));
            const runId = String(req.get("X-Irrigation-Run") || "").trim() || null;

            const out = await writeReading(snap.ref, reader, {
                readingStr: ai.leitura,
                digits: ai.digitos,
                confiancas: ai.confiancas,
                confidence: ai.confiancaMin,
                alert,
                capturedAt,
                source: "image",
                readerMac: req.get("X-Reader-Mac") || null,
                event,
                irrigationRunId: event === "periodico" ? null : runId,
                centralId: req.get("X-Central-Id") || null,
            });

            const litros =
                event !== "periodico" && runId && reader.readerId
                    ? await linkIrrigationRun(snap.ref, reader.readerId, runId)
                    : null;

            return res.status(200).json({
                evento: event,
                litros_regagem: litros,
                leitura: ai.leitura,
                digitos: ai.digitos,
                confiancas: ai.confiancas,
                confianca_min: ai.confiancaMin,
                alerta: alert,
                valor: out.readingValue,
                consumo: out.consumption,
                id: out.id,
            });
        } catch (error) {
            console.error("receiveHidrometerImage:", error);
            return res.status(500).json({ error: String(error) });
        }
    }
);

// ---------------------------------------------------------------------------
// 2) receiveHidrometerReading  -- LEITURA pronta (do servidor Python local)
// ---------------------------------------------------------------------------
export const receiveHidrometerReading = onRequest(async (req, res): Promise<any> => {
    if (req.method !== "POST") {
        return res.status(405).json({ error: "Método não permitido" });
    }

    const ingestKey = process.env.INGEST_KEY;
    if (ingestKey && req.get("X-Ingest-Key") !== ingestKey) {
        return res.status(401).json({ error: "chave de ingestão inválida" });
    }

    const body = (req.body || {}) as Record<string, any>;
    const readerIp = String(body.readerIp || "").trim();
    if (!readerIp) {
        return res.status(400).json({ error: "readerIp é obrigatório" });
    }

    const db = getFirestore();
    const readerRef = db.collection("esp32_reader").doc(ipToDocId(readerIp));

    try {
        const snap = await readerRef.get();
        if (!snap.exists) {
            return res.status(403).json({
                error: "leitor não cadastrado",
                detail: `nenhum leitor com IP ${readerIp}. Cadastre em AgroFlow > Plantações > Leitores.`,
            });
        }
        const reader = snap.data() as Record<string, any>;
        if (reader.isActive === false) {
            return res.status(403).json({ error: "leitor inativo", readerIp });
        }
        if (reader.deletedAt) {
            return res.status(403).json({ error: "leitor na lixeira", readerIp });
        }
        if (body.readerId && reader.readerId && body.readerId !== reader.readerId) {
            return res.status(403).json({ error: "readerId não confere com o cadastro" });
        }

        const capturedAt = body.capturedAt
            ? Timestamp.fromDate(new Date(body.capturedAt))
            : FieldValue.serverTimestamp();

        const out = await writeReading(readerRef, reader, {
            readingStr: String(body.reading ?? ""),
            digits: Array.isArray(body.digits) ? body.digits : [],
            confidence: typeof body.confidence === "number" ? body.confidence : null,
            alert: body.alert === true,
            capturedAt,
            source: "python-server",
            readerIp,
            readerMac: body.readerMac || null,
            plantationId: body.plantationId || null,
        });

        return res.status(200).json({ success: true, ...out });
    } catch (error) {
        console.error("receiveHidrometerReading:", error);
        return res.status(500).json({ error: String(error) });
    }
});
