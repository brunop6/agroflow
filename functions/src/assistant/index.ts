import { defineSecret } from "firebase-functions/params";
import { onCallGenkit } from "firebase-functions/v2/https";
import { HidrometerReadingRepository } from "../hidrometer/repositories/hidrometerReading.repository";
import { HidrometerHistoryService } from "../hidrometer/services/hidrometerHistory.service";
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
import { AssistantController } from "./controllers/assistant.controller";
import { AssistantToolsController } from "./controllers/assistantTools.controller";
import { ai, ASSISTANT_MODEL, FALLBACK_MODELS } from "./genkit";
import { AssistantInputSchema, AssistantOutputSchema } from "./models/assistant.models";
import { DevReportRepository } from "./repositories/devReport.repository";
import { GeminiRepository } from "./repositories/gemini.repository";
import { SupportTicketRepository } from "./repositories/supportTicket.repository";
import { AssistantService } from "./services/assistant.service";
import { PageLinkService } from "./services/pageLink.service";
import { SupportService } from "./services/support.service";

const GEMINI_API_KEY = defineSecret("GEMINI_API_KEY");

const plantationService = new PlantationService(new PlantationRepository());
const sensorService = new SensorService(new SensorRepository(), new SensorDataRepository());
const statisticalForecastService = new StatisticalForecastService();

const tools = new AssistantToolsController(
    plantationService,
    sensorService,
    new MoistureForecastService(
        sensorService,
        plantationService,
        statisticalForecastService,
        new TrainedForecastService(new SoilForecastModelRepository(), statisticalForecastService)
    ),
    new HidrometerHistoryService(new HidrometerReadingRepository()),
    new IrrigationHistoryService(new IrrigationHistoryRepository()),
    new SupportService(new DevReportRepository(), new SupportTicketRepository()),
    new PageLinkService()
).createTools(ai);

const assistantController = new AssistantController(
    new AssistantService(new GeminiRepository(ai, ASSISTANT_MODEL, FALLBACK_MODELS), tools)
);

const assistantChat = ai.defineFlow(
    { name: "assistantChat", inputSchema: AssistantInputSchema, outputSchema: AssistantOutputSchema },
    (input, { context }) => assistantController.chat(input, context)
);

// invoker "public": o login é checado no código; sem isso o Cloud Run barra com 403 sem CORS.
export const agroflowAssistant = onCallGenkit(
    {
        secrets: [GEMINI_API_KEY],
        region: DEFAULT_REGION,
        invoker: "public",
        enforceAppCheck: false,
        memory: "512MiB",
        cpu: 1,
        concurrency: 20,
        minInstances: 0,
        maxInstances: 10,
        timeoutSeconds: 60,
    },
    assistantChat
);
