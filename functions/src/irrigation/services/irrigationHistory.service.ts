import { IrrigationHistoryEntry } from "../models/irrigationHistory.models";
import { IrrigationHistoryRepository } from "../repositories/irrigationHistory.repository";

export class IrrigationHistoryService {
    constructor(private readonly irrigationHistoryRepository: IrrigationHistoryRepository) {}

    async getHistory(uid: string, plantationId?: string, max = 10): Promise<IrrigationHistoryEntry[]> {
        const all = await this.irrigationHistoryRepository.findByUser(uid, plantationId);
        all.sort((a, b) => b.date.getTime() - a.date.getTime());
        return all.slice(0, max);
    }
}
