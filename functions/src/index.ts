import { setGlobalOptions } from "firebase-functions";
import { onRequest } from "firebase-functions/v2/https";
import * as admin from "firebase-admin";

admin.initializeApp();

setGlobalOptions({ maxInstances: 10 });

// Legado fora do padrão CSR (depende do setGlobalOptions acima); migrar só quando for pedido.
export const receiveSensorData = onRequest(async (req, res): Promise<any> => {
    if (req.method !== 'POST') {
        return res.status(405).send('Método não permitido');
    }

    const { id, umidade, timestamp } = req.body;

    try {
        const sensorRef = admin.firestore().collection('sensors').doc(id);

        await sensorRef.set({
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
            status: "ativo"
        }, { merge: true });

        await sensorRef.collection('readings').add({
            value: umidade,
            timestamp: admin.firestore.Timestamp.fromMillis(timestamp)
        });

        return res.status(200).send({ success: true });
    } catch (error) {
        return res.status(500).send(error);
    }
});

export { agroflowAssistant } from "./assistant";
export { receiveHidrometerImage, receiveHidrometerReading } from "./hidrometer";
export { moistureForecast } from "./moisture";
export { generatePlantationReport } from "./report";
export { onSensorDataCreated } from "./sensors";
export { purgeTrash } from "./trash";
export { getWeatherData } from "./weather";
