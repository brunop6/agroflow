import { getFirestore } from "firebase-admin/firestore";
import { IrrigationHistoryEntry } from "../models/irrigationHistory.models";

const LATEST_ACROSS_PLANTATIONS = 50;

export class IrrigationHistoryRepository {
    // Com plantationId filtra sem orderBy (evita índice composto); a ordenação fica no service.
    async findByUser(uid: string, plantationId?: string): Promise<IrrigationHistoryEntry[]> {
        const col = getFirestore().collection("users").doc(uid).collection("history");
        const snap = plantationId
            ? await col.where("plantationId", "==", plantationId).get()
            : await col.orderBy("date", "desc").limit(LATEST_ACROSS_PLANTATIONS).get();
        return snap.docs.map((d) => {
            const v = d.data();
            return {
                plantationId: v.plantationId ?? "",
                date: v.date?.toDate?.() ?? new Date(0),
                data: Array.isArray(v.data) ? v.data : [],
            };
        });
    }
}
