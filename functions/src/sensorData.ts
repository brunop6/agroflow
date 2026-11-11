import { onDocumentCreated } from "firebase-functions/v2/firestore";
import * as admin from "firebase-admin";

/**
 * Roda a cada leitura que a central grava em sensor_data (via REST, sem login).
 *
 * A central não pode mexer em sensor/{MAC} (as regras exigem o dono logado), então
 * é aqui, com o Admin SDK, que:
 *  1. a leitura ganha `sentAt` (Timestamp) a partir do `timestamp` unix (segundos)
 *     -- é o campo que a previsão de umidade e o índice de sensor_data usam;
 *  2. o sensor ganha `lastInteraction` ("Último sinal" no app) e `lastPercentage`;
 *  3. a central também ganha `lastInteraction` (ela está viva: acabou de enviar).
 */
// A região TEM que ser a mesma do banco Firestore (southamerica-east1, ver firebase.json):
// sem ela a função ia para us-central1 e o gatilho não disparava.
export const onSensorDataCreated = onDocumentCreated(
    { document: "sensor_data/{dataId}", region: "southamerica-east1" },
    async (event) => {
    const snap = event.data;
    if (!snap) return;
    const v = snap.data();
    const db = admin.firestore();

    // `timestamp` vem como integerValue (pode chegar como string/number). Valores
    // abaixo de 2023-11 são tempo relativo de uma central sem NTP: usa a hora de chegada.
    const unix = Number(v.timestamp);
    const arrivedAt = admin.firestore.Timestamp.fromDate(new Date(event.time));
    const sentAt = Number.isFinite(unix) && unix >= 1700000000
        ? admin.firestore.Timestamp.fromMillis(unix * 1000)
        : arrivedAt;

    if (!v.sentAt) await snap.ref.update({ sentAt });

    const sensorId: string | undefined = v.sensorId;
    const centralId: string | undefined = v.centralId;
    const percentage = Number(v.percentage);

    if (sensorId) {
        const sensorRef = db.collection("sensor").doc(sensorId);
        await db.runTransaction(async (tx) => {
            const sensor = await tx.get(sensorRef);
            if (!sensor.exists) return;
            // Pendentes reenviados do SD chegam fora de ordem: não volta o "último sinal"
            const last: admin.firestore.Timestamp | undefined = sensor.data()?.lastReadingAt;
            if (last && last.toMillis() >= sentAt.toMillis()) return;
            tx.update(sensorRef, {
                lastInteraction: sentAt,
                lastReadingAt: sentAt,
                ...(Number.isFinite(percentage) ? { lastPercentage: percentage } : {}),
            });
        });
    }

    if (centralId) {
        const centralRef = db.collection("sensor").doc(centralId);
        const central = await centralRef.get();
        if (central.exists) await centralRef.update({ lastInteraction: arrivedAt });
    }
    }
);
