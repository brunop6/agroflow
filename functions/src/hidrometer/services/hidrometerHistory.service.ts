import { HidrometerReadingSummary } from "../models/hidrometer.models";
import { HidrometerReadingRepository } from "../repositories/hidrometerReading.repository";

export class HidrometerHistoryService {
    constructor(private readonly hidrometerReadingRepository: HidrometerReadingRepository) {}

    getReadings(uid: string, readerId?: string, max = 10): Promise<HidrometerReadingSummary[]> {
        return this.hidrometerReadingRepository.findByUser(uid, readerId, max);
    }
}
