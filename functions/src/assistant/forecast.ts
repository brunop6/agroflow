/**
 * forecast.ts -- Previsão de curto prazo da umidade do solo (Fase 1).
 *
 * NÃO é um modelo de ML treinado: é uma extrapolação estatística simples
 * (regressão linear) sobre as últimas leituras reais de um sensor periférico
 * (`sensor_data.percentage`), respondendo "em quantas horas a umidade cruza
 * o limite mínimo da plantação, no ritmo atual?".
 *
 * Serve como base honesta e disponível desde já (não depende de meses de
 * histórico acumulado). Quando houver dado suficiente, pode ser substituída
 * por um modelo treinado (ex.: gradient boosting sobre umidade+clima+irrigação)
 * seguindo o mesmo padrão usado no módulo de IA do hidrômetro
 * (agroflow_AIHidrometro): coletar -> estruturar -> treinar -> exportar -> servir.
 */

export interface MoistureSample {
    /** percentual de umidade do solo (0-100) */
    value: number;
    /** quando a leitura foi enviada pelo sensor */
    at: Date;
}

export type MoistureTrend = "caindo" | "subindo" | "estavel" | "sem_dados";

export interface MoistureForecast {
    status: MoistureTrend;
    /** última leitura usada (%) */
    lastValue: number | null;
    lastAt: Date | null;
    /** quantas leituras entraram na regressão/modelo */
    sampleCount: number;
    /** variação estimada de umidade por hora (negativo = caindo) */
    trendPerHour: number | null;
    /** horas estimadas até cruzar minMoisture, se a tendência for de queda */
    hoursToThreshold: number | null;
    /** data/hora estimada do cruzamento */
    etaAt: Date | null;
    message: string;
    /**
     * Qual fase gerou a previsão -- Fase 1 (regressão linear estatística,
     * sempre disponível) ou Fase 2 (rede treinada sobre dataset externo de
     * umidade do solo, usada quando há amostras e sinal suficientes; ver
     * trainedForecast.ts). Exposto pra ser honesto com o usuário/admin sobre
     * a origem do número.
     */
    model: "fase1_estatistico" | "fase2_treinado";
}

/**
 * Monta o resultado final (status/mensagem/ETA) a partir de uma taxa de
 * variação por hora já calculada -- usado tanto pela regressão linear da
 * Fase 1 quanto pela taxa implícita pela rede treinada da Fase 2
 * (trainedForecast.ts), pra manter status/mensagens consistentes entre as
 * duas.
 */
export function buildForecastFromRate(
    last: MoistureSample,
    sampleCount: number,
    ratePerHour: number,
    minMoisture: number,
    model: MoistureForecast["model"]
): MoistureForecast {
    if (Math.abs(ratePerHour) < STABLE_SLOPE_THRESHOLD) {
        return {
            status: "estavel",
            lastValue: last.value,
            lastAt: last.at,
            sampleCount,
            trendPerHour: ratePerHour,
            hoursToThreshold: null,
            etaAt: null,
            message: `Umidade estável em torno de ${last.value.toFixed(1)}% nas últimas leituras.`,
            model,
        };
    }

    if (ratePerHour > 0) {
        return {
            status: "subindo",
            lastValue: last.value,
            lastAt: last.at,
            sampleCount,
            trendPerHour: ratePerHour,
            hoursToThreshold: null,
            etaAt: null,
            message: `Umidade subindo (${last.value.toFixed(1)}%, +${ratePerHour.toFixed(2)} pp/h) -- provável chuva/irrigação recente.`,
            model,
        };
    }

    // caindo
    if (last.value <= minMoisture) {
        return {
            status: "caindo",
            lastValue: last.value,
            lastAt: last.at,
            sampleCount,
            trendPerHour: ratePerHour,
            hoursToThreshold: 0,
            etaAt: last.at,
            message: `Umidade já está em ${last.value.toFixed(1)}%, no limite mínimo (${minMoisture}%) ou abaixo -- irrigar o quanto antes.`,
            model,
        };
    }

    const hoursToThreshold = (last.value - minMoisture) / -ratePerHour;
    const etaAt = new Date(last.at.getTime() + hoursToThreshold * 3_600_000);

    return {
        status: "caindo",
        lastValue: last.value,
        lastAt: last.at,
        sampleCount,
        trendPerHour: ratePerHour,
        hoursToThreshold: Math.round(hoursToThreshold * 10) / 10,
        etaAt,
        message:
            `Umidade caindo (${last.value.toFixed(1)}% -> limite ${minMoisture}%) a ${(-ratePerHour).toFixed(2)} pp/h. ` +
            `No ritmo atual, cruza o limite em ~${hoursToThreshold.toFixed(1)} h ` +
            `(por volta de ${etaAt.toLocaleString("pt-BR")}).`,
        model,
    };
}

const MIN_SAMPLES = 3;
const STABLE_SLOPE_THRESHOLD = 0.02; // %/h -- abaixo disso, considera "estável"

/**
 * Regressão linear simples (mínimos quadrados) de `value` em função das
 * horas decorridas desde a 1ª amostra.
 */
function linearRegressionSlope(points: { hours: number; value: number }[]): number {
    const n = points.length;
    const sumX = points.reduce((s, p) => s + p.hours, 0);
    const sumY = points.reduce((s, p) => s + p.value, 0);
    const sumXY = points.reduce((s, p) => s + p.hours * p.value, 0);
    const sumXX = points.reduce((s, p) => s + p.hours * p.hours, 0);
    const denom = n * sumXX - sumX * sumX;
    if (Math.abs(denom) < 1e-9) return 0;
    return (n * sumXY - sumX * sumY) / denom;
}

export function computeMoistureForecast(
    samples: MoistureSample[],
    minMoisture: number,
    maxSamples = 12
): MoistureForecast {
    const clean = samples
        .filter((s) => Number.isFinite(s.value) && s.at instanceof Date && !Number.isNaN(s.at.getTime()))
        .sort((a, b) => a.at.getTime() - b.at.getTime())
        .slice(-maxSamples);

    if (clean.length === 0) {
        return {
            status: "sem_dados",
            lastValue: null,
            lastAt: null,
            sampleCount: 0,
            trendPerHour: null,
            hoursToThreshold: null,
            etaAt: null,
            message: "Nenhuma leitura de umidade recente encontrada para este sensor.",
            model: "fase1_estatistico",
        };
    }

    const last = clean[clean.length - 1];

    if (clean.length < MIN_SAMPLES) {
        return {
            status: "sem_dados",
            lastValue: last.value,
            lastAt: last.at,
            sampleCount: clean.length,
            trendPerHour: null,
            hoursToThreshold: null,
            etaAt: null,
            message:
                `Só ${clean.length} leitura(s) recente(s) -- ainda não dá para estimar tendência ` +
                `(última leitura: ${last.value.toFixed(1)}%).`,
            model: "fase1_estatistico",
        };
    }

    const t0 = clean[0].at.getTime();
    const points = clean.map((s) => ({ hours: (s.at.getTime() - t0) / 3_600_000, value: s.value }));
    const slope = linearRegressionSlope(points); // %/h

    return buildForecastFromRate(last, clean.length, slope, minMoisture, "fase1_estatistico");
}
