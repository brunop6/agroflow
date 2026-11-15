import { Timestamp } from "firebase-admin/firestore";
import { DevReportRepository } from "../repositories/devReport.repository";
import { SupportTicketRepository } from "../repositories/supportTicket.repository";

const SOURCE = "agente_ia";

export class SupportService {
    constructor(
        private readonly devReportRepository: DevReportRepository,
        private readonly supportTicketRepository: SupportTicketRepository
    ) {}

    createDevReport(
        uid: string,
        input: { description: string; context?: string; severity?: "baixa" | "media" | "alta" }
    ): Promise<string> {
        return this.devReportRepository.add({
            userId: uid,
            description: input.description,
            context: input.context ?? null,
            severity: input.severity ?? "media",
            status: "aberto",
            source: SOURCE,
            createdAt: Timestamp.now(),
        });
    }

    createSupportTicket(uid: string, input: { subject: string; description: string }): Promise<string> {
        return this.supportTicketRepository.add({
            userId: uid,
            subject: input.subject,
            description: input.description,
            status: "aguardando_humano",
            source: SOURCE,
            createdAt: Timestamp.now(),
        });
    }
}
