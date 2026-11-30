import { getFirestore, Timestamp } from "firebase-admin/firestore";
import { SensorReading } from "../models/sensor.models";

export class SensorDataRepository {
    async findRecentBySensor(sensorId: string, max: number): Promise<SensorReading[]> {
        const snap = await this.collection()
            .where("sensorId", "==", sensorId)
            .orderBy("sentAt", "desc")
            .limit(max)
            .get();
        return snap.docs.map((d) => {
            const v = d.data();
            const pct = typeof v.percentage === "string" ? parseFloat(v.percentage) : v.percentage;
            const at: Timestamp | undefined = v.sentAt;
            return { value: Number(pct), at: at?.toDate?.() ?? new Date(0) };
        });
    }

    async setSentAt(dataId: string, sentAt: Timestamp): Promise<void> {
        await this.collection().doc(dataId).update({ sentAt });
    }

    private collection() {
        return getFirestore().collection("sensor_data");
    }
}
