import { getFirestore } from "firebase-admin/firestore";

export class DevReportRepository {
    async add(report: Record<string, unknown>): Promise<string> {
        const ref = await getFirestore().collection("dev_report").add(report);
        return ref.id;
    }
}
