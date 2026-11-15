import { IrrigationHistoryService } from "../../irrigation/services/irrigationHistory.service";
import { MoistureForecastService } from "../../moisture/services/moistureForecast.service";
import { PlantationService } from "../../plantations/services/plantation.service";
import { SensorService } from "../../sensors/services/sensor.service";
import {
    PlantationNotFoundError,
    PlantationReportFile,
    SensorForecastSection,
} from "../models/plantationReport.models";
import { ReportPdfService } from "./reportPdf.service";

const HISTORY_ENTRIES = 15;

export class PlantationReportService {
    constructor(
        private readonly plantationService: PlantationService,
        private readonly sensorService: SensorService,
        private readonly irrigationHistoryService: IrrigationHistoryService,
        private readonly moistureForecastService: MoistureForecastService,
        private readonly reportPdfService: ReportPdfService
    ) {}

    async generate(uid: string, plantationId: string): Promise<PlantationReportFile> {
        const plantation = await this.plantationService.getPlantationById(uid, plantationId);
        if (!plantation) throw new PlantationNotFoundError();

        const sensors = await this.sensorService.getSensors(uid, plantationId);
        const moistureSensors = sensors.filter((s) => !s.isCentral);

        const sensorForecasts: SensorForecastSection[] = await Promise.all(
            moistureSensors.map(async (sensor) => ({
                sensorName: sensor.name || sensor.id,
                forecast: await this.moistureForecastService.forecastForSensor(uid, sensor.id),
            }))
        );

        const irrigationHistory = await this.irrigationHistoryService.getHistory(uid, plantationId, HISTORY_ENTRIES);

        const pdf = await this.reportPdfService.buildPlantationReportPdf({
            plantation,
            sensorForecasts,
            irrigationHistory,
            generatedAt: new Date(),
        });

        return {
            fileName: `relatorio-${plantation.name || plantationId}.pdf`.replace(/\s+/g, "-"),
            pdf,
        };
    }
}
