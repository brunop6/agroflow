import { getFirestore, Query, Timestamp } from "firebase-admin/firestore";
import { SensorRecord } from "../models/sensor.models";

export class SensorRepository {
    async findByUser(uid: string, plantationId?: string): Promise<SensorRecord[]> {
        let q = this.collection().where("userId", "==", uid) as Query;
        if (plantationId) q = q.where("plantationId", "==", plantationId);
        const snap = await q.get();
        return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    }

    async findById(sensorId: string): Promise<SensorRecord | null> {
        const doc = await this.collection().doc(sensorId).get();
        return doc.exists ? { id: doc.id, ...doc.data() } : null;
    }

    // Leituras pendentes reenviadas do SD chegam fora de ordem: a transação não deixa o "último sinal" voltar.
    async advanceLastReading(sensorId: string, sentAt: Timestamp, percentage?: number): Promise<void> {
        const db = getFirestore();
        const sensorRef = this.collection().doc(sensorId);
        await db.runTransaction(async (tx) => {
            const sensor = await tx.get(sensorRef);
            if (!sensor.exists) return;
            const last: Timestamp | undefined = sensor.data()?.lastReadingAt;
            if (last && last.toMillis() >= sentAt.toMillis()) return;
            tx.update(sensorRef, {
                lastInteraction: sentAt,
                lastReadingAt: sentAt,
                ...(percentage !== undefined ? { lastPercentage: percentage } : {}),
            });
        });
    }

    async touchLastInteraction(sensorId: string, at: Timestamp): Promise<void> {
        const ref = this.collection().doc(sensorId);
        const doc = await ref.get();
        if (doc.exists) await ref.update({ lastInteraction: at });
    }

    private collection() {
        return getFirestore().collection("sensor");
    }
}
