import { defineSecret } from "firebase-functions/params";
import { onCall } from "firebase-functions/v2/https";
import { DEFAULT_REGION } from "../shared/constants";
import { WeatherController } from "./controllers/weather.controller";
import { OpenWeatherRepository } from "./repositories/openWeather.repository";
import { WeatherService } from "./services/weather.service";

const OPENWEATHER_API_KEY = defineSecret("OPENWEATHER_API_KEY");

const weatherController = new WeatherController(
    new WeatherService(new OpenWeatherRepository(() => OPENWEATHER_API_KEY.value()))
);

export const getWeatherData = onCall(
    {
        region: DEFAULT_REGION,
        invoker: "public",
        secrets: [OPENWEATHER_API_KEY],
        memory: "256MiB",
        cpu: 1,
        concurrency: 80,
        minInstances: 0,
        maxInstances: 10,
        timeoutSeconds: 30,
    },
    (request) => weatherController.getWeatherData(request)
);
