/**
 * tools.ts -- Ferramentas (function-calling) que o agente pode acionar.
 *
 * O uid nunca é um parâmetro do schema de entrada de nenhuma tool: ele vem
 * sempre de `context.auth.uid` (verificado pelo onCallGenkit a partir do
 * token do Firebase Auth). Assim o modelo não tem como "escolher" ler os
 * dados de outro usuário, mesmo que tente via prompt injection.
 */
import { z } from "genkit";
import { ai } from "./genkit";
import * as data from "./data";

function requireUid(context: Record<string, any> | undefined): string {
    const uid = context?.auth?.uid;
    if (!uid) throw new Error("Usuário não autenticado.");
    return uid;
}

export const listarPlantacoes = ai.defineTool(
    {
        name: "listarPlantacoes",
        description:
            "Lista as plantações (talhões) cadastradas pelo usuário atual, com nome, " +
            "coeficiente de cultura (Kc) e faixa de umidade configurada.",
        inputSchema: z.object({}),
        outputSchema: z.array(
            z.object({
                id: z.string(),
                name: z.string(),
                baseKc: z.number().nullable(),
                minMoisture: z.number().nullable(),
                maxMoisture: z.number().nullable(),
            })
        ),
    },
    async (_input, { context }) => data.getPlantations(requireUid(context))
);

export const statusSensores = ai.defineTool(
    {
        name: "statusSensores",
        description:
            "Lista os sensores (centrais e periféricos) cadastrados pelo usuário, opcionalmente " +
            "filtrando por plantação. Use para responder perguntas sobre quantos sensores existem, " +
            "quais estão ativos, etc.",
        inputSchema: z.object({
            plantationId: z.string().optional().describe("id da plantação para filtrar (opcional)"),
        }),
        outputSchema: z.array(
            z.object({
                id: z.string(),
                name: z.string(),
                isCentral: z.boolean(),
                plantationId: z.string().nullable(),
                isActive: z.boolean(),
            })
        ),
    },
    async (input, { context }) => data.getSensors(requireUid(context), input.plantationId)
);

export const previsaoUmidade = ai.defineTool(
    {
        name: "previsaoUmidade",
        description:
            "Estima, a partir das últimas leituras reais de um sensor periférico de umidade, se a " +
            "umidade do solo está subindo, caindo ou estável, e em quantas horas deve cruzar o limite " +
            "mínimo configurado da plantação (previsão de curto prazo, não é um modelo treinado). " +
            "Use `statusSensores` antes para descobrir o id do sensor periférico.",
        inputSchema: z.object({ sensorId: z.string() }),
        outputSchema: z.object({
            status: z.enum(["caindo", "subindo", "estavel", "sem_dados"]),
            lastValue: z.number().nullable(),
            sampleCount: z.number(),
            hoursToThreshold: z.number().nullable(),
            message: z.string(),
        }),
    },
    async (input, { context }) => {
        const r = await data.forecastForSensor(requireUid(context), input.sensorId);
        return {
            status: r.status,
            lastValue: r.lastValue,
            sampleCount: r.sampleCount,
            hoursToThreshold: r.hoursToThreshold,
            message: r.message,
        };
    }
);

export const historicoHidrometro = ai.defineTool(
    {
        name: "historicoHidrometro",
        description:
            "Lista as últimas leituras de consumo de água registradas pelos leitores ESP32-CAM de " +
            "hidrômetro do usuário (via IA de visão computacional). Use para responder sobre consumo " +
            "de água medido, litros, m³, ou se alguma leitura teve baixa confiança (alerta).",
        inputSchema: z.object({
            readerId: z.string().optional().describe("id do leitor específico (opcional)"),
        }),
        outputSchema: z.array(
            z.object({
                readerId: z.string().nullable(),
                reading: z.string(),
                readingValue: z.number().nullable(),
                capturedAt: z.string(),
                alert: z.boolean(),
            })
        ),
    },
    async (input, { context }) => {
        const list = await data.getHidrometerReadings(requireUid(context), input.readerId);
        return list.map((r) => ({ ...r, capturedAt: r.capturedAt.toISOString() }));
    }
);

export const necessidadeIrrigacao = ai.defineTool(
    {
        name: "necessidadeIrrigacao",
        description:
            "Lista o histórico de necessidade hídrica calculada pelo motor agronômico " +
            "(Hargreaves-Samani) por plantação: lâmina necessária (mm) e chuva efetiva por dia.",
        inputSchema: z.object({
            plantationId: z.string().optional(),
        }),
        outputSchema: z.array(
            z.object({
                plantationId: z.string(),
                date: z.string(),
                data: z.array(
                    z.object({
                        irrigationId: z.string(),
                        irrigationNeeds: z.number(),
                        effectiveRain: z.number(),
                    })
                ),
            })
        ),
    },
    async (input, { context }) => {
        const list = await data.getIrrigationHistory(requireUid(context), input.plantationId);
        return list.map((h) => ({ ...h, date: h.date.toISOString() }));
    }
);

export const criarChamadoDev = ai.defineTool(
    {
        name: "criarChamadoDev",
        description:
            "Registra um problema técnico (bug, erro, comportamento inesperado) relatado pelo usuário " +
            "para a equipe de desenvolvimento do AgroFlow revisar. Use quando o usuário claramente " +
            "descrever um defeito do sistema (não uma dúvida de uso).",
        inputSchema: z.object({
            description: z.string().describe("descrição do problema, na íntegra, em português"),
            context: z.string().optional().describe("página/funcionalidade onde ocorreu, se souber"),
            severity: z.enum(["baixa", "media", "alta"]).optional(),
        }),
        outputSchema: z.object({ id: z.string(), mensagem: z.string() }),
    },
    async (input, { context }) => {
        const id = await data.createDevReport(requireUid(context), input);
        return { id, mensagem: "Chamado registrado para a equipe de desenvolvimento." };
    }
);

export const criarSolicitacaoAtendimento = ai.defineTool(
    {
        name: "criarSolicitacaoAtendimento",
        description:
            "Registra um pedido de atendimento humano. Use quando o usuário pedir explicitamente para " +
            "falar com uma pessoa, ou quando ele respondeu sim depois que você ofereceu o atendimento. " +
            "Nunca use sem uma dessas duas confirmações.",
        inputSchema: z.object({
            subject: z.string().describe("resumo curto do assunto"),
            description: z.string().describe("detalhes da conversa/solicitação"),
        }),
        outputSchema: z.object({ id: z.string(), mensagem: z.string() }),
    },
    async (input, { context }) => {
        const id = await data.createSupportTicket(requireUid(context), input);
        return { id, mensagem: "Solicitação registrada. Um atendente entrará em contato." };
    }
);

// ---------------------------------------------------------------------------
// Mapa de páginas -- não é uma tool de dados, é estático (não precisa de LLM
// pra "buscar", mas exposto como tool pra o modelo escolher quando sugerir).
// ---------------------------------------------------------------------------
const PAGE_MAP: Record<string, { path: string; label: string; palavras: string[] }> = {
    dashboard: { path: "/dashboard", label: "Início (o que fazer hoje)", palavras: ["painel", "início", "resumo geral", "o que fazer hoje", "avisos", "notificações"] },
    plantacoes: { path: "/plantations", label: "Lavouras", palavras: ["plantação", "talhão", "lavoura", "área"] },
    novaPlantacao: { path: "/plantations/create", label: "Cadastrar lavoura", palavras: ["nova plantação", "nova lavoura", "cadastrar talhão", "cadastrar lavoura"] },
    quantoRegar: { path: "/plantations/irrigation-control", label: "Quanto regar hoje", palavras: ["quanto regar", "quanto irrigar", "tempo de irrigação", "calcular irrigação", "ligar a irrigação"] },
    sensores: { path: "/plantations/sensors", label: "Sensores de solo", palavras: ["sensor", "central", "periférico", "lora", "antena", "umidade do solo"] },
    novoSensor: { path: "/plantations/sensors/create", label: "Cadastrar sensor", palavras: ["cadastrar sensor", "novo sensor", "adicionar sensor", "cadastrar antena"] },
    leitores: { path: "/plantations/readers", label: "Água gasta (medidores)", palavras: ["hidrômetro", "esp32-cam", "leitor", "medidor", "água gasta", "consumo de água"] },
    historicoLeituras: { path: "/plantations/readers/history", label: "Leituras do hidrômetro", palavras: ["histórico de consumo de água", "histórico de consumo", "leituras do hidrômetro", "consumo de água", "hidrômetro"] },
    historico: { path: "/history", label: "Histórico de irrigação", palavras: ["histórico", "consumo", "necessidade hídrica", "quem mais precisou"] },
    lixeira: { path: "/trash", label: "Lixeira", palavras: ["lixeira", "apaguei", "excluí", "deletei", "recuperar", "restaurar", "desfazer exclusão"] },
    ajustes: { path: "/settings", label: "Ajuda e ajustes", palavras: ["tema escuro", "modo escuro", "tamanho do texto", "letra maior", "ajustes", "configurações", "o que significa"] },
    perfil: { path: "/profile", label: "Perfil", palavras: ["perfil", "conta", "dados pessoais", "foto"] },
};

export const linkDaPagina = ai.defineTool(
    {
        name: "linkDaPagina",
        description:
            "Retorna a rota (link) da página do AgroFlow mais relacionada a uma intenção do usuário. " +
            "Use quando o usuário pedir uma tela, ou quando ele precisar agir numa tela para resolver " +
            "o que perguntou (nesse caso, ofereça o link numa frase curta).",
        inputSchema: z.object({
            intencao: z.string().describe("o que o usuário quer fazer, em poucas palavras"),
        }),
        outputSchema: z.object({
            path: z.string(),
            label: z.string(),
        }).nullable(),
    },
    async (input) => {
        const alvo = input.intencao.toLowerCase();
        let melhor: { path: string; label: string } | null = null;
        let melhorScore = 0;
        for (const entry of Object.values(PAGE_MAP)) {
            // soma o comprimento das palavras/frases que batem -- frases mais
            // longas e específicas pesam mais que várias palavras genéricas
            // curtas (ex.: "histórico de consumo" > "histórico" + "consumo").
            const score = entry.palavras
                .filter((p) => alvo.includes(p))
                .reduce((sum, p) => sum + p.length, 0);
            if (score > melhorScore) {
                melhorScore = score;
                melhor = { path: entry.path, label: entry.label };
            }
        }
        return melhor;
    }
);

export const ALL_TOOLS = [
    listarPlantacoes,
    statusSensores,
    previsaoUmidade,
    historicoHidrometro,
    necessidadeIrrigacao,
    criarChamadoDev,
    criarSolicitacaoAtendimento,
    linkDaPagina,
];
