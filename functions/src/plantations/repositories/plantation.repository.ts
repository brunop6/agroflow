import { DocumentSnapshot, getFirestore } from "firebase-admin/firestore";
import { PlantationRecord } from "../models/plantation.models";

export class PlantationRepository {
    async findAllByUser(uid: string): Promise<PlantationRecord[]> {
        const snap = await this.collection(uid).get();
        return snap.docs.map((d) => this.toRecord(d));
    }

    async findById(uid: string, plantationId: string): Promise<PlantationRecord | null> {
        const doc = await this.collection(uid).doc(plantationId).get();
        return doc.exists ? this.toRecord(doc) : null;
    }

    private collection(uid: string) {
        return getFirestore().collection("users").doc(uid).collection("plantations");
    }

    private toRecord(doc: DocumentSnapshot): PlantationRecord {
        const v = doc.data() ?? {};
        return {
            id: doc.id,
            name: v.name ?? "",
            baseKc: v.baseKc ?? null,
            minMoisture: v.minMoisture ?? null,
            maxMoisture: v.maxMoisture ?? null,
            deletedAt: v.deletedAt,
        };
    }
}
