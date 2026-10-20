/**
 * flow.ts -- Fluxo de conversa do assistente do AgroFlow.
 *
 * `context.auth` é preenchido automaticamente pelo `onCallGenkit` (que
 * verifica o token do Firebase Auth antes de rodar o flow) -- ver index.ts.
 * As tools (tools.ts) leem `context.auth.uid` sozinhas: o modelo nunca vê
 * nem escolhe de quem são os dados.
 */
import { z } from "genkit";
import { ai } from "./genkit";
import { ALL_TOOLS } from "./tools";
import type { MessageData } from "genkit";

const SYSTEM_PROMPT = `
Você é o assistente virtual do AgroFlow, uma plataforma de apoio ao manejo de
irrigação de precisão. Responda sempre em português do Brasil, de forma curta,
direta e prática -- o usuário é produtor rural, não é técnico de TI.

Regras:
1. Só afirme dados (leituras, consumo, plantações, sensores) depois de checar
   com as ferramentas disponíveis. Nunca invente números.
2. Quando a pergunta tiver relação com uma tela específica do sistema, chame
   "linkDaPagina" e mencione o link/página sugerida na resposta.
3. Se o usuário descrever um erro, comportamento inesperado ou bug do
   sistema, chame "criarChamadoDev" para registrar para os desenvolvedores,
   e avise que foi registrado.
4. Se o usuário pedir para falar com uma pessoa, ou se depois de tentar
   ajudar você não conseguir resolver, chame "criarSolicitacaoAtendimento" e
   avise que alguém vai entrar em contato.
5. Se não houver dado suficiente para responder algo (ex.: sensor sem
   leituras), diga isso claramente em vez de supor.
6. Nunca peça nem revele senhas, chaves de API ou tokens.
7. Se o usuário excluiu algo por engano (lavoura, sistema de irrigação,
   sensor ou medidor), explique que nada é apagado de primeira: o item fica
   na Lixeira por até 30 dias e dá para restaurar nesse prazo; depois disso
   ele é apagado para sempre. Chame "linkDaPagina" para levar até lá.
`.trim();

const HistoryTurnSchema = z.object({
    role: z.enum(["user", "model"]),
    text: z.string(),
});

export const AssistantInputSchema = z.object({
    message: z.string().min(1).max(2000),
    history: z.array(HistoryTurnSchema).max(20).optional(),
});

export const AssistantOutputSchema = z.object({
    reply: z.string(),
    links: z.array(z.object({ path: z.string(), label: z.string() })),
    devReportId: z.string().nullable(),
    supportTicketId: z.string().nullable(),
});

export const assistantChat = ai.defineFlow(
    {
        name: "assistantChat",
        inputSchema: AssistantInputSchema,
        outputSchema: AssistantOutputSchema,
    },
    async (input, { context }) => {
        if (!context?.auth?.uid) {
            throw new Error("Usuário não autenticado.");
        }

        const messages: MessageData[] = (input.history ?? []).map((h) => ({
            role: h.role,
            content: [{ text: h.text }],
        }));
        messages.push({ role: "user", content: [{ text: input.message }] });

        const response = await ai.generate({
            system: SYSTEM_PROMPT,
            messages,
            tools: ALL_TOOLS,
            context,
        });

        const links: Array<{ path: string; label: string }> = [];
        let devReportId: string | null = null;
        let supportTicketId: string | null = null;

        for (const msg of response.messages) {
            if (msg.role !== "tool") continue;
            for (const part of msg.content) {
                const tr = part.toolResponse;
                if (!tr) continue;
                if (tr.name === "linkDaPagina" && tr.output) {
                    const out = tr.output as { path: string; label: string };
                    if (out?.path) links.push(out);
                } else if (tr.name === "criarChamadoDev" && tr.output) {
                    devReportId = (tr.output as { id: string }).id ?? null;
                } else if (tr.name === "criarSolicitacaoAtendimento" && tr.output) {
                    supportTicketId = (tr.output as { id: string }).id ?? null;
                }
            }
        }

        return {
            reply: response.text || "Não consegui gerar uma resposta agora. Tente novamente.",
            links,
            devReportId,
            supportTicketId,
        };
    }
);
