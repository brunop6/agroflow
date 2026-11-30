import { Timestamp } from "firebase-admin/firestore";
import { SensorDataCreated } from "../models/sensor.models";
import { SensorDataRepository } from "../repositories/sensorData.repository";
import { SensorRepository } from "../repositories/sensor.repository";

// Abaixo disso (2023-11) o timestamp é tempo relativo de uma central sem NTP.
const MIN_SYNCED_UNIX_SECONDS = 1700000000;

export class SensorDataIngestionService {
    constructor(
        private readonly sensorRepository: SensorRepository,
        private readonly sensorDataRepository: SensorDataRepository
    ) {}

    async handleCreated({ id, data, time }: SensorDataCreated): Promise<void> {
        const unix = Number(data.timestamp);
        const arrivedAt = Timestamp.fromDate(new Date(time));
        const sentAt = Number.isFinite(unix) && unix >= MIN_SYNCED_UNIX_SECONDS
            ? Timestamp.fromMillis(unix * 1000)
            : arrivedAt;

        if (!data.sentAt) await this.sensorDataRepository.setSentAt(id, sentAt);

        const sensorId: string | undefined = data.sensorId;
        const centralId: string | undefined = data.centralId;
        const percentage = Number(data.percentage);

        if (sensorId) {
            await this.sensorRepository.advanceLastReading(
                sensorId,
                sentAt,
                Number.isFinite(percentage) ? percentage : undefined
            );
        }

        if (centralId) await this.sensorRepository.touchLastInteraction(centralId, arrivedAt);
    }
}
