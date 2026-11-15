import { getFirestore } from "firebase-admin/firestore";
import { StoredDocument } from "../models/hidrometer.models";

export class Esp32ReaderRepository {
    async findByDeviceKey(deviceKey: string): Promise<StoredDocument | null> {
        const q = await this.collection().where("deviceKey", "==", deviceKey).limit(1).get();
        if (q.empty) return null;
        const doc = q.docs[0];
        return { id: doc.id, data: doc.data() };
    }

    async findByIp(ip: string): Promise<StoredDocument | null> {
        const doc = await this.collection().doc(this.ipToDocId(ip)).get();
        return doc.exists ? { id: doc.id, data: doc.data() ?? {} } : null;
    }

    async merge(readerDocId: string, fields: Record<string, unknown>): Promise<void> {
        await this.collection().doc(readerDocId).set(fields, { merge: true });
    }

    private ipToDocId(ip: string): string {
        return String(ip || "").trim().replace(/[.:]/g, "_");
    }

    private collection() {
        return getFirestore().collection("esp32_reader");
    }
}
