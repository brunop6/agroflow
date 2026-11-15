import { ForecastModel, MoistureForecast, MoistureSample } from "../models/moistureForecast.models";

const MIN_SAMPLES = 3;
const STABLE_SLOPE_THRESHOLD = 0.02; // pp/h
const MAX_SAMPLES = 12;

// Fase 1: regressão linear sobre as últimas leituras reais, sem modelo treinado.
export class StatisticalForecastService {
    computeMoistureForecast(
        samples: MoistureSample[],
        minMoisture: number,
        maxSamples = MAX_SAMPLES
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
        const slope = this.linearRegressionSlope(points);

        return this.buildForecastFromRate(last, clean.length, slope, minMoisture, "fase1_estatistico");
    }

    // Compartilhado com a Fase 2 para manter status e mensagens iguais entre as duas.
    buildForecastFromRate(
        last: MoistureSample,
        sampleCount: number,
        ratePerHour: number,
        minMoisture: number,
        model: ForecastModel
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

    private linearRegressionSlope(points: { hours: number; value: number }[]): number {
        const n = points.length;
        const sumX = points.reduce((s, p) => s + p.hours, 0);
        const sumY = points.reduce((s, p) => s + p.value, 0);
        const sumXY = points.reduce((s, p) => s + p.hours * p.value, 0);
        const sumXX = points.reduce((s, p) => s + p.hours * p.hours, 0);
        const denom = n * sumXX - sumX * sumX;
        if (Math.abs(denom) < 1e-9) return 0;
        return (n * sumXY - sumX * sumY) / denom;
    }
}
