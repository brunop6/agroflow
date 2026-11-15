import { getFirestore, Query, Timestamp } from "firebase-admin/firestore";

// As consultas em collectionGroup por deletedAt dependem do índice COLLECTION_GROUP do firestore.indexes.json.
export class TrashRepository {
    deleteExpiredPlantations(limit: Timestamp): Promise<number> {
        return this.deleteAll(getFirestore().collectionGroup("plantations").where("deletedAt", "<=", limit));
    }

    deleteExpiredIrrigations(limit: Timestamp): Promise<number> {
        return this.deleteAll(getFirestore().collectionGroup("irrigations").where("deletedAt", "<=", limit));
    }

    deleteExpiredSensors(limit: Timestamp): Promise<number> {
        return this.deleteAll(getFirestore().collection("sensor").where("deletedAt", "<=", limit));
    }

    deleteExpiredReaders(limit: Timestamp): Promise<number> {
        return this.deleteAll(getFirestore().collection("esp32_reader").where("deletedAt", "<=", limit));
    }

    // recursiveDelete leva junto as subcoleções (ex.: irrigations de uma lavoura).
    private async deleteAll(q: Query): Promise<number> {
        const db = getFirestore();
        const snap = await q.get();
        for (const d of snap.docs) {
            await db.recursiveDelete(d.ref);
        }
        return snap.size;
    }
}
