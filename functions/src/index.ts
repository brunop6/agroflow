import { setGlobalOptions } from "firebase-functions";
import { onRequest } from "firebase-functions/v2/https";
import * as admin from "firebase-admin";

admin.initializeApp();

setGlobalOptions({ maxInstances: 10 });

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

// Hidrômetro: foto -> IA na própria Cloud Function (receiveHidrometerImage)
// e leitura já pronta vinda do servidor Python (receiveHidrometerReading).
export { receiveHidrometerImage, receiveHidrometerReading } from "./hidrometer";

// Agente de IA (Genkit + Gemini) e previsão de curto prazo de umidade do solo.
export { agroflowAssistant, moistureForecast } from "./assistant";

// Relatório em PDF de uma plantação (umidade + irrigação).
export { generatePlantationReport } from "./report";

// Leitura nova da central em sensor_data -> sentAt + "Último sinal" do sensor e da central.
export { onSensorDataCreated } from "./sensorData";

// Lixeira: apaga de vez o que está lá há mais de 30 dias (roda 1x por dia).
export { purgeTrash } from "./trash";

// Previsão do tempo (OpenWeather One Call 3.0) — primeiro módulo no padrão CSR.
export { getWeatherData } from "./weather";
