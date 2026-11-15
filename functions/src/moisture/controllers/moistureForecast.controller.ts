import { CallableRequest, HttpsError } from "firebase-functions/v2/https";
import { requireAuth } from "../../shared/auth";
import { MoistureForecastResponse } from "../models/moistureForecast.models";
import { MoistureForecastService } from "../services/moistureForecast.service";

export class MoistureForecastController {
    constructor(private readonly moistureForecastService: MoistureForecastService) {}

    async getMoistureForecast(request: CallableRequest<unknown>): Promise<MoistureForecastResponse> {
        const uid = requireAuth(request);

        const sensorId = (request.data as Record<string, unknown> | null)?.sensorId;
        if (!sensorId || typeof sensorId !== "string") {
            throw new HttpsError("invalid-argument", "sensorId é obrigatório.");
        }

        const r = await this.moistureForecastService.forecastForSensor(uid, sensorId);
        return {
            status: r.status,
            lastValue: r.lastValue,
            lastAt: r.lastAt?.toISOString() ?? null,
            sampleCount: r.sampleCount,
            trendPerHour: r.trendPerHour,
            hoursToThreshold: r.hoursToThreshold,
            etaAt: r.etaAt?.toISOString() ?? null,
            message: r.message,
            sensorName: r.sensorName,
            plantationId: r.plantationId,
            model: r.model,
        };
    }
}
