import * as logger from "firebase-functions/logger";
import { TrashService } from "../services/trash.service";

export class TrashController {
    constructor(private readonly trashService: TrashService) {}

    async purgeTrash(): Promise<void> {
        const result = await this.trashService.purgeExpired();
        logger.info("purgeTrash: itens apagados de vez", result);
    }
}
