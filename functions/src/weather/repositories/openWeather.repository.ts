import { ExternalServiceError } from "../../shared/errors";
import { OneCallQuery, OneCallResponse } from "../models/weather.models";

const ONE_CALL_URL = "https://api.openweathermap.org/data/3.0/onecall";
const SOURCE = "OpenWeather";

export class OpenWeatherRepository {
    // Provider em vez do valor: o secret só pode ser lido em runtime, não na carga do módulo.
    constructor(private readonly getApiKey: () => string) {}

    async fetchOneCall(query: OneCallQuery): Promise<OneCallResponse> {
        const params = new URLSearchParams({
            lat: String(query.lat),
            lon: String(query.lon),
            exclude: query.exclude,
            units: query.units,
            lang: query.lang,
            appid: this.getApiKey(),
        });

        let response: Response;
        try {
            response = await fetch(`${ONE_CALL_URL}?${params}`);
        } catch (error) {
            throw new ExternalServiceError(SOURCE, undefined, error);
        }

        if (!response.ok) throw new ExternalServiceError(SOURCE, response.status);
        return (await response.json()) as OneCallResponse;
    }
}
