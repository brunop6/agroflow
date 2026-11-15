import { PlantationService } from "../../plantations/services/plantation.service";
import { SensorService } from "../../sensors/services/sensor.service";
import { SensorMoistureForecast } from "../models/moistureForecast.models";
import { StatisticalForecastService } from "./statisticalForecast.service";
import { TrainedForecastService } from "./trainedForecast.service";

const DEFAULT_MIN_MOISTURE = 30;

export class MoistureForecastService {
    constructor(
        private readonly sensorService: SensorService,
        private readonly plantationService: PlantationService,
        private readonly statisticalForecastService: StatisticalForecastService,
        private readonly trainedForecastService: TrainedForecastService
    ) {}

    async forecastForSensor(uid: string, sensorId: string): Promise<SensorMoistureForecast> {
        const sensor = await this.sensorService.getOwnedSensor(uid, sensorId);
        if (!sensor) {
            return {
                ...this.statisticalForecastService.computeMoistureForecast([], 0),
                sensorName: "desconhecido",
                plantationId: null,
            };
        }

        const plantationId = sensor.plantationId ?? null;
        let minMoisture = DEFAULT_MIN_MOISTURE;
        if (plantationId) {
            minMoisture = (await this.plantationService.getMinMoisture(uid, plantationId)) ?? DEFAULT_MIN_MOISTURE;
        }

        const samples = await this.sensorService.getRecentReadings(sensorId);
        const forecast =
            (await this.trainedForecastService.computeTrainedForecast(samples, minMoisture)) ??
            this.statisticalForecastService.computeMoistureForecast(samples, minMoisture);

        return {
            ...forecast,
            sensorName: sensor.name ?? sensorId,
            plantationId,
        };
    }
}
