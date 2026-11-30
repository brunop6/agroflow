import * as crypto from "crypto";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import {
    EmptyImageError,
    ImageIngestionInput,
    ImageIngestionResult,
    ReaderData,
    ReaderRejectedError,
    ReadingEvent,
    ReadingIngestionInput,
    WriteReadingInput,
    WriteReadingResult,
} from "../models/hidrometer.models";
import { Esp32ReaderRepository } from "../repositories/esp32Reader.repository";
import { HidrometerReadingRepository } from "../repositories/hidrometerReading.repository";
import { DigitRecognitionService } from "./digitRecognition.service";

const MIN_JPEG_BYTES = 100;
const MIN_SYNCED_UNIX_SECONDS = 1700000000;

export class HidrometerReadingService {
    constructor(
        private readonly esp32ReaderRepository: Esp32ReaderRepository,
        private readonly hidrometerReadingRepository: HidrometerReadingRepository,
        private readonly digitRecognitionService: DigitRecognitionService,
        private readonly confidenceThreshold: number
    ) {}

    // A deviceKey (48 hex aleatórios) identifica e autentica o leitor.
    async ingestImage(input: ImageIngestionInput): Promise<ImageIngestionResult> {
        const found = await this.esp32ReaderRepository.findByDeviceKey(input.readerKey);
        if (!found) throw new ReaderRejectedError({ error: "chave inválida" });
        const reader = found.data;

        if (input.readerId && reader.readerId && !this.timingSafeEqualStr(reader.readerId, input.readerId)) {
            throw new ReaderRejectedError({ error: "readerId não confere com a chave" });
        }
        if (reader.isActive === false) {
            throw new ReaderRejectedError({ error: "leitor inativo", readerId: reader.readerId });
        }
        if (reader.deletedAt) {
            throw new ReaderRejectedError({ error: "leitor na lixeira", readerId: reader.readerId });
        }
        if (!input.jpeg || input.jpeg.length < MIN_JPEG_BYTES) throw new EmptyImageError();

        const ai = await this.digitRecognitionService.runModel(input.jpeg);
        const alert = ai.confiancaMin < this.confidenceThreshold;
        const capturedAt = this.parseCapturedAt(input.capturedAtHeader);
        const event = this.parseEvent(input.eventHeader);
        const runId = String(input.irrigationRunHeader || "").trim() || null;

        const reading = await this.writeReading(found.id, reader, {
            readingStr: ai.leitura,
            digits: ai.digitos,
            confiancas: ai.confiancas,
            confidence: ai.confiancaMin,
            alert,
            capturedAt,
            source: "image",
            readerMac: input.readerMac,
            event,
            irrigationRunId: event === "periodico" ? null : runId,
            centralId: input.centralId,
        });

        const irrigationLiters =
            event !== "periodico" && runId && reader.readerId
                ? await this.linkIrrigationRun(found.id, reader.readerId, runId)
                : null;

        return { event, irrigationLiters, ai, alert, reading };
    }

    async ingestReading({ readerIp, body }: ReadingIngestionInput): Promise<WriteReadingResult> {
        const found = await this.esp32ReaderRepository.findByIp(readerIp);
        if (!found) {
            throw new ReaderRejectedError({
                error: "leitor não cadastrado",
                detail: `nenhum leitor com IP ${readerIp}. Cadastre em AgroFlow > Plantações > Leitores.`,
            });
        }
        const reader = found.data;
        if (reader.isActive === false) {
            throw new ReaderRejectedError({ error: "leitor inativo", readerIp });
        }
        if (reader.deletedAt) {
            throw new ReaderRejectedError({ error: "leitor na lixeira", readerIp });
        }
        if (body.readerId && reader.readerId && body.readerId !== reader.readerId) {
            throw new ReaderRejectedError({ error: "readerId não confere com o cadastro" });
        }

        const capturedAt = body.capturedAt
            ? Timestamp.fromDate(new Date(body.capturedAt))
            : FieldValue.serverTimestamp();

        return this.writeReading(found.id, reader, {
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
    }

    private async writeReading(
        readerDocId: string,
        reader: ReaderData,
        p: WriteReadingInput
    ): Promise<WriteReadingResult> {
        const now = FieldValue.serverTimestamp();
        const readingValue = this.parseReading(p.readingStr);

        const id = await this.hidrometerReadingRepository.add({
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
        });

        // Foto antiga guardada no SD da central não sobrescreve a última leitura nem gera consumo negativo.
        const novaMs = p.capturedAt instanceof Timestamp ? p.capturedAt.toMillis() : Date.now();
        const ultimaMs = (reader.lastReadingAt as Timestamp | undefined)?.toMillis?.() ?? 0;
        if (novaMs < ultimaMs) {
            return { id, readingValue, consumption: null };
        }

        let consumption: number | null = null;
        if (readingValue != null && typeof reader.lastReadingValue === "number") {
            const diff = readingValue - reader.lastReadingValue;
            if (diff >= 0) consumption = diff;
        }

        await this.esp32ReaderRepository.merge(readerDocId, {
            lastReading: p.readingStr,
            lastReadingValue: readingValue,
            lastReadingConfidence: p.confidence,
            lastReadingAt: p.capturedAt,
            lastConsumption: consumption,
            updatedAt: now,
        });

        return { id, readingValue, consumption };
    }

    // Quando a regagem já tem as fotos de início e fim (em qualquer ordem), grava os litros na foto do fim.
    private async linkIrrigationRun(readerDocId: string, readerId: string, runId: string): Promise<number | null> {
        const docs = await this.hidrometerReadingRepository.findByIrrigationRun(readerId, runId);
        const inicio = docs.find((d) => d.data.event === "inicio_irrigacao");
        const fim = docs.find((d) => d.data.event === "fim_irrigacao");
        if (!inicio || !fim) return null;

        const v0 = inicio.data.readingValue;
        const v1 = fim.data.readingValue;
        if (typeof v0 !== "number" || typeof v1 !== "number" || v1 < v0) return null;

        const litros = Math.round((v1 - v0) * 1000 * 10) / 10; // m³ -> litros
        const t0 = (inicio.data.capturedAt as Timestamp)?.toMillis?.() ?? 0;
        const t1 = (fim.data.capturedAt as Timestamp)?.toMillis?.() ?? 0;
        const minutos = t0 && t1 && t1 >= t0 ? Math.round((t1 - t0) / 60000) : null;

        await this.hidrometerReadingRepository.merge(fim.id, {
            irrigationLiters: litros,
            irrigationMinutes: minutos,
            irrigationStartReadingId: inicio.id,
        });
        await this.esp32ReaderRepository.merge(readerDocId, {
            lastIrrigationLiters: litros,
            lastIrrigationMinutes: minutos,
            lastIrrigationAt: fim.data.capturedAt,
        });
        return litros;
    }

    private parseEvent(v: string | undefined): ReadingEvent {
        return v === "inicio_irrigacao" || v === "fim_irrigacao" ? v : "periodico";
    }

    // Fotos guardadas no SD chegam atrasadas: vale a hora da captura enviada pela central.
    private parseCapturedAt(v: string | undefined): Timestamp {
        const s = Number(v);
        return Number.isFinite(s) && s > MIN_SYNCED_UNIX_SECONDS ? Timestamp.fromMillis(s * 1000) : Timestamp.now();
    }

    // "01234,5" ou "1234.5" -> 1234.5
    private parseReading(reading: string): number | null {
        const n = Number(String(reading ?? "").replace(",", "."));
        return Number.isFinite(n) ? n : null;
    }

    private timingSafeEqualStr(a: string, b: string): boolean {
        const ba = Buffer.from(String(a));
        const bb = Buffer.from(String(b));
        if (ba.length !== bb.length) return false;
        return crypto.timingSafeEqual(ba, bb);
    }
}
