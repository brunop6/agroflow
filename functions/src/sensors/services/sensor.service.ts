import { SensorReading, SensorRecord, SensorSummary } from "../models/sensor.models";
import { SensorDataRepository } from "../repositories/sensorData.repository";
import { SensorRepository } from "../repositories/sensor.repository";

const RECENT_READINGS = 12;

export class SensorService {
    constructor(
        private readonly sensorRepository: SensorRepository,
        private readonly sensorDataRepository: SensorDataRepository
    ) {}

    async getSensors(uid: string, plantationId?: string): Promise<SensorSummary[]> {
        const records = await this.sensorRepository.findByUser(uid, plantationId);
        return records.filter((s) => !s.deletedAt).map((s) => ({
            id: s.id,
            name: s.name ?? "",
            isCentral: s.type === true,
            plantationId: s.plantationId ?? null,
            isActive: s.isActive ?? true,
        }));
    }

    async getOwnedSensor(uid: string, sensorId: string): Promise<SensorRecord | null> {
        const sensor = await this.sensorRepository.findById(sensorId);
        return sensor?.userId === uid ? sensor : null;
    }

    async getRecentReadings(sensorId: string, max = RECENT_READINGS): Promise<SensorReading[]> {
        const readings = await this.sensorDataRepository.findRecentBySensor(sensorId, max);
        return readings.filter((s) => Number.isFinite(s.value));
    }
}
