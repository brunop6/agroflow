import { setGlobalOptions } from "firebase-functions";
import * as admin from "firebase-admin";

admin.initializeApp();

setGlobalOptions({ maxInstances: 10 });

export { agroflowAssistant } from "./assistant";
export { receiveHidrometerImage, receiveHidrometerReading } from "./hidrometer";
export { moistureForecast } from "./moisture";
export { generatePlantationReport } from "./report";
export { onSensorDataCreated } from "./sensors";
export { purgeTrash } from "./trash";
export { getWeatherData } from "./weather";
