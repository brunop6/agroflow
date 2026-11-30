import { FirestoreEvent, QueryDocumentSnapshot } from "firebase-functions/v2/firestore";
import { SensorDataIngestionService } from "../services/sensorDataIngestion.service";

export class SensorDataController {
    constructor(private readonly sensorDataIngestionService: SensorDataIngestionService) {}

    async onCreated(event: FirestoreEvent<QueryDocumentSnapshot | undefined>): Promise<void> {
        const snap = event.data;
        if (!snap) return;
        await this.sensorDataIngestionService.handleCreated({
            id: snap.id,
            data: snap.data(),
            time: event.time,
        });
    }
}
