import { z } from "genkit";

// O uid nunca entra no schema de uma tool: vem sempre do context.auth verificado pelo onCallGenkit.
export const ASSISTANT_TOOLS = {
    listarPlantacoes: {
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
    statusSensores: {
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
    previsaoUmidade: {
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
    historicoHidrometro: {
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
    necessidadeIrrigacao: {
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
    criarChamadoDev: {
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
    criarSolicitacaoAtendimento: {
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
    linkDaPagina: {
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
};
