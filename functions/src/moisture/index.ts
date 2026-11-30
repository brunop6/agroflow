import { onCall } from "firebase-functions/v2/https";
import { PlantationRepository } from "../plantations/repositories/plantation.repository";
import { PlantationService } from "../plantations/services/plantation.service";
import { SensorDataRepository } from "../sensors/repositories/sensorData.repository";
import { SensorRepository } from "../sensors/repositories/sensor.repository";
import { SensorService } from "../sensors/services/sensor.service";
import { DEFAULT_REGION } from "../shared/constants";
import { MoistureForecastController } from "./controllers/moistureForecast.controller";
import { SoilForecastModelRepository } from "./repositories/soilForecastModel.repository";
import { MoistureForecastService } from "./services/moistureForecast.service";
import { StatisticalForecastService } from "./services/statisticalForecast.service";
import { TrainedForecastService } from "./services/trainedForecast.service";

const statisticalForecastService = new StatisticalForecastService();
const moistureForecastController = new MoistureForecastController(
    new MoistureForecastService(
        new SensorService(new SensorRepository(), new SensorDataRepository()),
        new PlantationService(new PlantationRepository()),
        statisticalForecastService,
        new TrainedForecastService(new SoilForecastModelRepository(), statisticalForecastService)
    )
);

// 512MiB: a Fase 2 carrega o modelo ONNX, que não cabe em 256MiB.
export const moistureForecast = onCall(
    {
        region: DEFAULT_REGION,
        invoker: "public",
        memory: "512MiB",
        cpu: 1,
        concurrency: 8,
        minInstances: 0,
        maxInstances: 10,
        timeoutSeconds: 60,
    },
    (request) => moistureForecastController.getMoistureForecast(request)
);
