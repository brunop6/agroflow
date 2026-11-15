import * as logger from "firebase-functions/logger";
import { MoistureForecast, MoistureSample } from "../models/moistureForecast.models";
import { SoilForecastModelRepository } from "../repositories/soilForecastModel.repository";
import { StatisticalForecastService } from "./statisticalForecast.service";

// O min_range do treino está na escala do sensor do dataset; para o % do AgroFlow, 1.5pp já é sinal.
const MIN_RANGE_PERCENT = 1.5;

// Fase 2: a rede prevê a forma da curva numa janela normalizada pelo próprio min/max.
export class TrainedForecastService {
    constructor(
        private readonly soilForecastModelRepository: SoilForecastModelRepository,
        private readonly statisticalForecastService: StatisticalForecastService
    ) {}

    async computeTrainedForecast(samples: MoistureSample[], minMoisture: number): Promise<MoistureForecast | null> {
        const window = this.soilForecastModelRepository.window;
        const clean = samples
            .filter((s) => Number.isFinite(s.value) && s.at instanceof Date && !Number.isNaN(s.at.getTime()))
            .sort((a, b) => a.at.getTime() - b.at.getTime());

        if (clean.length < window) return null;

        const windowSamples = clean.slice(-window);
        const values = windowSamples.map((s) => s.value);
        const wmin = Math.min(...values);
        const wmax = Math.max(...values);
        const range = wmax - wmin;
        if (range < MIN_RANGE_PERCENT) return null;

        const first = windowSamples[0];
        const last = windowSamples[windowSamples.length - 1];
        const elapsedHours = (last.at.getTime() - first.at.getTime()) / 3_600_000;
        if (elapsedHours <= 0) return null;

        const normWindow = values.map((v) => (v - wmin) / range);
        const hourFrac = last.at.getHours() + last.at.getMinutes() / 60;
        const hourSin = Math.sin((2 * Math.PI * hourFrac) / 24);
        const hourCos = Math.cos((2 * Math.PI * hourFrac) / 24);

        const input = this.soilForecastModelRepository.createInput([...normWindow, hourSin, hourCos]);

        try {
            const targetNorm = await this.soilForecastModelRepository.predict(input);
            if (!Number.isFinite(targetNorm)) return null;

            const predictedValue = wmin + targetNorm * range;
            const ratePerHour = (predictedValue - last.value) / elapsedHours;

            return this.statisticalForecastService.buildForecastFromRate(
                last,
                clean.length,
                ratePerHour,
                minMoisture,
                "fase2_treinado"
            );
        } catch (err) {
            logger.error("Falha na inferência da Fase 2 (previsão de umidade), caindo pra Fase 1:", err);
            return null;
        }
    }
}
