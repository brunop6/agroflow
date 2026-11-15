import { onDocumentCreated } from "firebase-functions/v2/firestore";
import { DEFAULT_REGION } from "../shared/constants";
import { SensorDataController } from "./controllers/sensorData.controller";
import { SensorDataRepository } from "./repositories/sensorData.repository";
import { SensorRepository } from "./repositories/sensor.repository";
import { SensorDataIngestionService } from "./services/sensorDataIngestion.service";

const sensorDataController = new SensorDataController(
    new SensorDataIngestionService(new SensorRepository(), new SensorDataRepository())
);

// A região do trigger tem que ser a mesma do banco Firestore, senão o gatilho não dispara.
export const onSensorDataCreated = onDocumentCreated(
    {
        document: "sensor_data/{dataId}",
        region: DEFAULT_REGION,
        memory: "256MiB",
        cpu: 1,
        concurrency: 80,
        minInstances: 0,
        maxInstances: 10,
        timeoutSeconds: 60,
    },
    (event) => sensorDataController.onCreated(event)
);
