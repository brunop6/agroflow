/**
 * data.ts -- Acesso ao Firestore usado pelas ferramentas do agente.
 * Funções simples (sem Genkit aqui), fáceis de testar isoladamente e
 * reaproveitadas tanto pelas tools de IA quanto pela function de previsão.
 *
 * IMPORTANTE: toda função aqui recebe `uid` explicitamente e filtra por ele
 * -- nunca confie num uid vindo do modelo/prompt; ele sempre vem do
 * `context.auth` verificado pelo Firebase (ver assistant/flow.ts).
 */
import { getFirestore, Timestamp, Query } from "firebase-admin/firestore";
import { computeMoistureForecast, MoistureForecast, MoistureSample } from "./forecast";
import { computeTrainedForecast } from "./trainedForecast";

function db() {
    return getFirestore();
}

// ---------------------------------------------------------------------------
export interface PlantationSummary {
    id: string;
    name: string;
    baseKc: number;
    minMoisture: number;
    maxMoisture: number;
}

export async function getPlantations(uid: string): Promise<PlantationSummary[]> {
    const snap = await db().collection("users").doc(uid).collection("plantations").get();
    // itens na lixeira (deletedAt) não contam
    return snap.docs.filter((d) => !d.data().deletedAt).map((d) => {
        const v = d.data();
        return {
            id: d.id,
            name: v.name ?? "",
            baseKc: v.baseKc ?? null,
            minMoisture: v.minMoisture ?? null,
            maxMoisture: v.maxMoisture ?? null,
        };
    });
}

export async function getPlantationById(uid: string, plantationId: string): Promise<PlantationSummary | null> {
    const doc = await db().collection("users").doc(uid).collection("plantations").doc(plantationId).get();
    if (!doc.exists || doc.data()?.deletedAt) return null;
    const v = doc.data() ?? {};
    return {
        id: doc.id,
        name: v.name ?? "",
        baseKc: v.baseKc ?? null,
        minMoisture: v.minMoisture ?? null,
        maxMoisture: v.maxMoisture ?? null,
    };
}

// ---------------------------------------------------------------------------
export interface SensorSummary {
    id: string;
    name: string;
    isCentral: boolean;
    plantationId: string | null;
    isActive: boolean;
}

export async function getSensors(uid: string, plantationId?: string): Promise<SensorSummary[]> {
    let q = db().collection("sensor").where("userId", "==", uid) as Query;
    if (plantationId) q = q.where("plantationId", "==", plantationId);
    const snap = await q.get();
    return snap.docs.filter((d) => !d.data().deletedAt).map((d) => {
        const v = d.data();
        return {
            id: d.id,
            name: v.name ?? "",
            isCentral: v.type === true,
            plantationId: v.plantationId ?? null,
            isActive: v.isActive ?? true,
        };
    });
}

export async function getRecentSensorReadings(sensorId: string, max = 12): Promise<MoistureSample[]> {
    const snap = await db()
        .collection("sensor_data")
        .where("sensorId", "==", sensorId)
        .orderBy("sentAt", "desc")
        .limit(max)
        .get();
    return snap.docs
        .map((d) => {
            const v = d.data();
            const pct = typeof v.percentage === "string" ? parseFloat(v.percentage) : v.percentage;
            const at: Timestamp | undefined = v.sentAt;
            return { value: Number(pct), at: at?.toDate?.() ?? new Date(0) };
        })
        .filter((s) => Number.isFinite(s.value));
}

export async function forecastForSensor(
    uid: string,
    sensorId: string
): Promise<MoistureForecast & { sensorName: string; plantationId: string | null }> {
    const sensorDoc = await db().collection("sensor").doc(sensorId).get();
    const sensor = sensorDoc.data();
    if (!sensorDoc.exists || sensor?.userId !== uid) {
        return {
            ...computeMoistureForecast([], 0),
            sensorName: "desconhecido",
            plantationId: null,
        };
    }
    const plantationId: string | null = sensor?.plantationId ?? null;
    let minMoisture = 30;
    if (plantationId) {
        const pDoc = await db().collection("users").doc(uid).collection("plantations").doc(plantationId).get();
        minMoisture = pDoc.data()?.minMoisture ?? 30;
    }
    const samples = await getRecentSensorReadings(sensorId);
    // Fase 2 (modelo treinado) quando há amostras/sinal suficiente; senão
    // cai pra Fase 1 (regressão linear estatística) -- ver trainedForecast.ts.
    const forecast = (await computeTrainedForecast(samples, minMoisture)) ?? computeMoistureForecast(samples, minMoisture);
    return {
        ...forecast,
        sensorName: sensor?.name ?? sensorId,
        plantationId,
    };
}

// ---------------------------------------------------------------------------
export interface HidrometerReadingSummary {
    readerId: string | null;
    reading: string;
    readingValue: number | null;
    capturedAt: Date;
    alert: boolean;
}

export async function getHidrometerReadings(
    uid: string,
    readerId?: string,
    max = 10
): Promise<HidrometerReadingSummary[]> {
    let q = db().collection("hidrometer_reading").where("userId", "==", uid) as Query;
    if (readerId) q = q.where("readerId", "==", readerId);
    q = q.orderBy("capturedAt", "desc").limit(max);
    const snap = await q.get();
    return snap.docs.map((d) => {
        const v = d.data();
        return {
            readerId: v.readerId ?? null,
            reading: v.reading ?? "",
            readingValue: v.readingValue ?? null,
            capturedAt: v.capturedAt?.toDate?.() ?? new Date(0),
            alert: v.alert === true,
        };
    });
}

// ---------------------------------------------------------------------------
export interface IrrigationHistoryEntry {
    plantationId: string;
    date: Date;
    data: Array<{ irrigationId: string; irrigationNeeds: number; effectiveRain: number }>;
}

export async function getIrrigationHistory(
    uid: string,
    plantationId?: string,
    max = 10
): Promise<IrrigationHistoryEntry[]> {
    const col = db().collection("users").doc(uid).collection("history");
    // Com plantationId, filtra na própria query (sem orderBy, pra não exigir
    // índice composto) e ordena aqui -- antes pegava os 50 mais recentes de
    // todas as lavouras e filtrava depois, e uma lavoura podia ficar sem nada.
    const snap = plantationId
        ? await col.where("plantationId", "==", plantationId).get()
        : await col.orderBy("date", "desc").limit(50).get();
    const all = snap.docs.map((d) => {
        const v = d.data();
        return {
            plantationId: v.plantationId ?? "",
            date: v.date?.toDate?.() ?? new Date(0),
            data: Array.isArray(v.data) ? v.data : [],
        };
    });
    all.sort((a, b) => b.date.getTime() - a.date.getTime());
    return all.slice(0, max);
}

// ---------------------------------------------------------------------------
export async function createDevReport(
    uid: string,
    input: { description: string; context?: string; severity?: "baixa" | "media" | "alta" }
): Promise<string> {
    const ref = await db()
        .collection("dev_report")
        .add({
            userId: uid,
            description: input.description,
            context: input.context ?? null,
            severity: input.severity ?? "media",
            status: "aberto",
            source: "agente_ia",
            createdAt: Timestamp.now(),
        });
    return ref.id;
}

export async function createSupportTicket(
    uid: string,
    input: { subject: string; description: string }
): Promise<string> {
    const ref = await db().collection("support_ticket").add({
        userId: uid,
        subject: input.subject,
        description: input.description,
        status: "aguardando_humano",
        source: "agente_ia",
        createdAt: Timestamp.now(),
    });
    return ref.id;
}
