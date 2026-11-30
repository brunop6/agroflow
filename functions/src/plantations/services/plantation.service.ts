import { PlantationRecord, PlantationSummary } from "../models/plantation.models";
import { PlantationRepository } from "../repositories/plantation.repository";

export class PlantationService {
    constructor(private readonly plantationRepository: PlantationRepository) {}

    async getPlantations(uid: string): Promise<PlantationSummary[]> {
        const records = await this.plantationRepository.findAllByUser(uid);
        return records.filter((p) => !p.deletedAt).map((p) => this.toSummary(p));
    }

    async getPlantationById(uid: string, plantationId: string): Promise<PlantationSummary | null> {
        const record = await this.plantationRepository.findById(uid, plantationId);
        if (!record || record.deletedAt) return null;
        return this.toSummary(record);
    }

    // Inclui lavouras na lixeira: a previsão de um sensor ainda vinculado usa o limite configurado.
    async getMinMoisture(uid: string, plantationId: string): Promise<number | null> {
        const record = await this.plantationRepository.findById(uid, plantationId);
        return record?.minMoisture ?? null;
    }

    private toSummary({ deletedAt: _deletedAt, ...summary }: PlantationRecord): PlantationSummary {
        return summary;
    }
}
