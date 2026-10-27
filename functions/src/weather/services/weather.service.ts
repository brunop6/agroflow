import { GetWeatherDataRequest, OneCallResponse } from "../models/weather.models";
import { OpenWeatherRepository } from "../repositories/openWeather.repository";

export class WeatherService {
    constructor(private readonly openWeatherRepository: OpenWeatherRepository) {}

    getForecast({ lat, lon, exclude = "" }: GetWeatherDataRequest): Promise<OneCallResponse> {
        return this.openWeatherRepository.fetchOneCall({
            lat,
            lon,
            exclude,
            units: "metric",
            lang: "pt_br",
        });
    }
}
