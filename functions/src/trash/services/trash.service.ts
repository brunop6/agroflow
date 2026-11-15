import { Timestamp } from "firebase-admin/firestore";
import { DIAS_LIXEIRA, PurgeTrashResult } from "../models/trash.models";
import { TrashRepository } from "../repositories/trash.repository";

export class TrashService {
    constructor(private readonly trashRepository: TrashRepository) {}

    async purgeExpired(): Promise<PurgeTrashResult> {
        const limite = Timestamp.fromMillis(Date.now() - DIAS_LIXEIRA * 24 * 3600 * 1000);

        const lavouras = await this.trashRepository.deleteExpiredPlantations(limite);
        const irrigacoes = await this.trashRepository.deleteExpiredIrrigations(limite);
        const sensores = await this.trashRepository.deleteExpiredSensors(limite);
        const medidores = await this.trashRepository.deleteExpiredReaders(limite);

        return { lavouras, irrigacoes, sensores, medidores };
    }
}
