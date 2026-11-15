export interface MoistureSample {
    value: number;
    at: Date;
}

export type MoistureTrend = "caindo" | "subindo" | "estavel" | "sem_dados";

export type ForecastModel = "fase1_estatistico" | "fase2_treinado";

export interface MoistureForecast {
    status: MoistureTrend;
    lastValue: number | null;
    lastAt: Date | null;
    sampleCount: number;
    trendPerHour: number | null;
    hoursToThreshold: number | null;
    etaAt: Date | null;
    message: string;
    model: ForecastModel;
}

export interface SensorMoistureForecast extends MoistureForecast {
    sensorName: string;
    plantationId: string | null;
}

export interface MoistureForecastResponse {
    status: MoistureTrend;
    lastValue: number | null;
    lastAt: string | null;
    sampleCount: number;
    trendPerHour: number | null;
    hoursToThreshold: number | null;
    etaAt: string | null;
    message: string;
    sensorName: string;
    plantationId: string | null;
    model: ForecastModel;
}
