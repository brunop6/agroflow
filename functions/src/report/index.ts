import { onCall } from "firebase-functions/v2/https";
import { IrrigationHistoryRepository } from "../irrigation/repositories/irrigationHistory.repository";
import { IrrigationHistoryService } from "../irrigation/services/irrigationHistory.service";
import { SoilForecastModelRepository } from "../moisture/repositories/soilForecastModel.repository";
import { MoistureForecastService } from "../moisture/services/moistureForecast.service";
import { StatisticalForecastService } from "../moisture/services/statisticalForecast.service";
import { TrainedForecastService } from "../moisture/services/trainedForecast.service";
import { PlantationRepository } from "../plantations/repositories/plantation.repository";
import { PlantationService } from "../plantations/services/plantation.service";
import { SensorDataRepository } from "../sensors/repositories/sensorData.repository";
import { SensorRepository } from "../sensors/repositories/sensor.repository";
import { SensorService } from "../sensors/services/sensor.service";
import { DEFAULT_REGION } from "../shared/constants";
import { PlantationReportController } from "./controllers/plantationReport.controller";
import { PlantationReportService } from "./services/plantationReport.service";
import { ReportPdfService } from "./services/reportPdf.service";

const plantationService = new PlantationService(new PlantationRepository());
const sensorService = new SensorService(new SensorRepository(), new SensorDataRepository());
const statisticalForecastService = new StatisticalForecastService();

const plantationReportController = new PlantationReportController(
    new PlantationReportService(
        plantationService,
        sensorService,
        new IrrigationHistoryService(new IrrigationHistoryRepository()),
        new MoistureForecastService(
            sensorService,
            plantationService,
            statisticalForecastService,
            new TrainedForecastService(new SoilForecastModelRepository(), statisticalForecastService)
        ),
        new ReportPdfService()
    )
);

// 512MiB: a previsão de cada sensor pode carregar o modelo ONNX.
export const generatePlantationReport = onCall(
    {
        region: DEFAULT_REGION,
        invoker: "public",
        memory: "512MiB",
        cpu: 1,
        concurrency: 4,
        minInstances: 0,
        maxInstances: 5,
        timeoutSeconds: 60,
    },
    (request) => plantationReportController.generatePlantationReport(request)
);
