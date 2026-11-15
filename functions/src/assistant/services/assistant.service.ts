import type { ActionContext, MessageData, ToolAction } from "genkit";
import { AssistantInput, AssistantOutput, PageLink, SYSTEM_PROMPT } from "../models/assistant.models";
import { GeminiRepository } from "../repositories/gemini.repository";

const FALLBACK_REPLY = "Não consegui gerar uma resposta agora. Tente novamente.";

export class AssistantService {
    constructor(
        private readonly geminiRepository: GeminiRepository,
        private readonly tools: ToolAction[]
    ) {}

    async chat(input: AssistantInput, context: ActionContext | undefined): Promise<AssistantOutput> {
        const response = await this.geminiRepository.generate({
            system: SYSTEM_PROMPT,
            messages: this.buildMessages(input),
            tools: this.tools,
            context,
            // baixa criatividade: responde o que foi pedido, sem floreio
            config: { temperature: 0.2 },
            maxTurns: 4,
        });

        const links: PageLink[] = [];
        let devReportId: string | null = null;
        let supportTicketId: string | null = null;

        for (const msg of response.messages) {
            if (msg.role !== "tool") continue;
            for (const part of msg.content) {
                const tr = part.toolResponse;
                if (!tr) continue;
                if (tr.name === "linkDaPagina" && tr.output) {
                    const out = tr.output as PageLink;
                    if (out?.path) links.push(out);
                } else if (tr.name === "criarChamadoDev" && tr.output) {
                    devReportId = (tr.output as { id: string }).id ?? null;
                } else if (tr.name === "criarSolicitacaoAtendimento" && tr.output) {
                    supportTicketId = (tr.output as { id: string }).id ?? null;
                }
            }
        }

        return {
            reply: response.text || FALLBACK_REPLY,
            links,
            devReportId,
            supportTicketId,
        };
    }

    // O Gemini exige que a conversa comece pelo usuário: descarta a boas-vindas (role "model") do app.
    private buildMessages(input: AssistantInput): MessageData[] {
        const history = [...(input.history ?? [])];
        while (history.length && history[0].role !== "user") history.shift();
        const messages: MessageData[] = history.map((h) => ({
            role: h.role,
            content: [{ text: h.text }],
        }));
        messages.push({ role: "user", content: [{ text: input.message }] });
        return messages;
    }
}
