import { IrrigationHistoryEntry } from "../../irrigation/models/irrigationHistory.models";
import { MoistureForecast } from "../../moisture/models/moistureForecast.models";
import { PlantationSummary } from "../../plantations/models/plantation.models";

export interface SensorForecastSection {
    sensorName: string;
    forecast: MoistureForecast;
}

export interface PlantationReportInput {
    plantation: PlantationSummary;
    sensorForecasts: SensorForecastSection[];
    irrigationHistory: IrrigationHistoryEntry[];
    generatedAt: Date;
}

export interface PlantationReportFile {
    fileName: string;
    pdf: Buffer;
}

export interface PlantationReportResponse {
    fileName: string;
    pdfBase64: string;
}

export class PlantationNotFoundError extends Error {
    constructor() {
        super("Plantação não encontrada.");
        this.name = "PlantationNotFoundError";
    }
}
