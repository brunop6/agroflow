import { getFirestore } from "firebase-admin/firestore";

export class SupportTicketRepository {
    async add(ticket: Record<string, unknown>): Promise<string> {
        const ref = await getFirestore().collection("support_ticket").add(ticket);
        return ref.id;
    }
}
