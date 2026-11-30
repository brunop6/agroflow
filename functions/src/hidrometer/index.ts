import { onRequest } from "firebase-functions/v2/https";
import { DEFAULT_REGION } from "../shared/constants";
import { HidrometerController } from "./controllers/hidrometer.controller";
import { DigitModelRepository } from "./repositories/digitModel.repository";
import { Esp32ReaderRepository } from "./repositories/esp32Reader.repository";
import { HidrometerReadingRepository } from "./repositories/hidrometerReading.repository";
import { DigitRecognitionService } from "./services/digitRecognition.service";
import { HidrometerReadingService } from "./services/hidrometerReading.service";

const digitRecognitionService = new DigitRecognitionService(
    new DigitModelRepository(),
    process.env.HIDRO_ENHANCE === "1"
);
const hidrometerController = new HidrometerController(
    new HidrometerReadingService(
        new Esp32ReaderRepository(),
        new HidrometerReadingRepository(),
        digitRecognitionService,
        Number(process.env.HIDRO_CONF_MIN || "0.8")
    ),
    digitRecognitionService,
    () => process.env.INGEST_KEY
);

export const receiveHidrometerImage = onRequest(
    {
        region: DEFAULT_REGION,
        cors: false,
        memory: "512MiB",
        cpu: 1,
        concurrency: 4,
        minInstances: 0,
        maxInstances: 5,
        timeoutSeconds: 60,
    },
    (req, res) => hidrometerController.receiveImage(req, res)
);

// Exceção à região padrão: o servidor Python local chama a URL de us-central1.
export const receiveHidrometerReading = onRequest(
    {
        region: "us-central1",
        cors: false,
        memory: "256MiB",
        cpu: 1,
        concurrency: 80,
        minInstances: 0,
        maxInstances: 10,
        timeoutSeconds: 60,
    },
    (req, res) => hidrometerController.receiveReading(req, res)
);
