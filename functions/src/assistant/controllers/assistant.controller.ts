import { HttpsError } from "firebase-functions/v2/https";
import type { ActionContext } from "genkit";
import { ExternalServiceError } from "../../shared/errors";
import { AssistantInput, AssistantOutput } from "../models/assistant.models";
import { AssistantService } from "../services/assistant.service";

export class AssistantController {
    constructor(private readonly assistantService: AssistantService) {}

    async chat(input: AssistantInput, context: ActionContext | undefined): Promise<AssistantOutput> {
        if (!context?.auth?.uid) {
            throw new HttpsError("unauthenticated", "Faça login novamente.");
        }

        try {
            return await this.assistantService.chat(input, context);
        } catch (error) {
            if (error instanceof ExternalServiceError) {
                const cause = error.cause as any;
                throw new HttpsError(
                    "unavailable",
                    "O assistente está sobrecarregado agora. Tente de novo em alguns instantes.",
                    String(cause?.message ?? cause)
                );
            }
            throw error;
        }
    }
}
