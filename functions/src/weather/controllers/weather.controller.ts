import * as logger from "firebase-functions/logger";
import { CallableRequest, HttpsError } from "firebase-functions/v2/https";
import { requireAuth } from "../../shared/auth";
import { ExternalServiceError } from "../../shared/errors";
import {
    GetWeatherDataRequest,
    ONE_CALL_BLOCKS,
    OneCallBlock,
    OneCallResponse,
} from "../models/weather.models";
import { WeatherService } from "../services/weather.service";

export class WeatherController {
    constructor(private readonly weatherService: WeatherService) {}

    async getWeatherData(request: CallableRequest<unknown>): Promise<OneCallResponse> {
        requireAuth(request);
        const payload = this.parseGetWeatherDataRequest(request.data);

        try {
            return await this.weatherService.getForecast(payload);
        } catch (error) {
            if (error instanceof ExternalServiceError) {
                logger.error("getWeatherData: falha na fonte externa", {
                    source: error.source,
                    status: error.status,
                });
                throw new HttpsError("unavailable", "Falha ao consultar a previsão do tempo.");
            }
            throw error;
        }
    }

    private parseGetWeatherDataRequest(data: unknown): GetWeatherDataRequest {
        const { lat, lon, exclude } = (data ?? {}) as Record<string, unknown>;

        if (!this.isCoordinate(lat, 90)) {
            throw new HttpsError("invalid-argument", "lat deve ser um número entre -90 e 90.");
        }
        if (!this.isCoordinate(lon, 180)) {
            throw new HttpsError("invalid-argument", "lon deve ser um número entre -180 e 180.");
        }
        if (exclude !== undefined && !this.isValidExclude(exclude)) {
            throw new HttpsError(
                "invalid-argument",
                `exclude deve conter apenas: ${ONE_CALL_BLOCKS.join(", ")}.`
            );
        }

        return { lat, lon, exclude };
    }

    private isCoordinate(value: unknown, limit: number): value is number {
        return typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= limit;
    }

    private isValidExclude(value: unknown): value is string {
        if (typeof value !== "string") return false;
        if (value === "") return true;
        return value
            .split(",")
            .every((block) => ONE_CALL_BLOCKS.includes(block.trim() as OneCallBlock));
    }
}
