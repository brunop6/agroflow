import { getFirestore, Query } from "firebase-admin/firestore";
import { HidrometerReadingSummary, StoredDocument } from "../models/hidrometer.models";

export class HidrometerReadingRepository {
    async add(reading: Record<string, unknown>): Promise<string> {
        const ref = await this.collection().add(reading);
        return ref.id;
    }

    async findByIrrigationRun(readerId: string, runId: string): Promise<StoredDocument[]> {
        const snap = await this.collection()
            .where("readerId", "==", readerId)
            .where("irrigationRunId", "==", runId)
            .get();
        return snap.docs.map((d) => ({ id: d.id, data: d.data() }));
    }

    async merge(readingId: string, fields: Record<string, unknown>): Promise<void> {
        await this.collection().doc(readingId).set(fields, { merge: true });
    }

    async findByUser(uid: string, readerId: string | undefined, max: number): Promise<HidrometerReadingSummary[]> {
        let q = this.collection().where("userId", "==", uid) as Query;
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

    private collection() {
        return getFirestore().collection("hidrometer_reading");
    }
}
