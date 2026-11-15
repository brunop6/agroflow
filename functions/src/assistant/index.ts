import { onCallGenkit, onCall, HttpsError } from "firebase-functions/v2/https";
import { GEMINI_API_KEY } from "./genkit";
import { assistantChat } from "./flow";
import { forecastForSensor } from "./data";

export { GEMINI_API_KEY };

/**
 * agroflowAssistant -- callable do chat do agente.
 * onCallGenkit já verifica o token do Firebase Auth do chamador e injeta o
 * resultado em `context.auth` dentro do flow (ver flow.ts).
 */
export const agroflowAssistant = onCallGenkit(
    {
        secrets: [GEMINI_API_KEY],
        region: "southamerica-east1",
        // a tool previsaoUmidade pode carregar o modelo ONNX (não cabe em 256MiB)
        memory: "512MiB",
        timeoutSeconds: 60,
        // callable precisa ser invocável por allUsers no Cloud Run (o login é
        // checado dentro do código); sem isso o Google barra com 403 sem CORS.
        invoker: "public",
        // exige login; o app já manda o token do Firebase Auth automaticamente
        // via httpsCallable do @angular/fire quando o usuário está autenticado.
        enforceAppCheck: false,
    },
    assistantChat
);

/**
 * moistureForecast -- previsão de umidade "crua" (sem LLM), pro card do
 * dashboard/irrigation-control que só precisa dos números, não de texto.
 */
export const moistureForecast = onCall(
    { region: "southamerica-east1", memory: "512MiB", invoker: "public" },
    async (request) => {
        const uid = request.auth?.uid;
        if (!uid) throw new HttpsError("unauthenticated", "Faça login novamente.");

        const sensorId = request.data?.sensorId;
        if (!sensorId || typeof sensorId !== "string") {
            throw new HttpsError("invalid-argument", "sensorId é obrigatório.");
        }

        const r = await forecastForSensor(uid, sensorId);
        return {
            status: r.status,
            lastValue: r.lastValue,
            lastAt: r.lastAt?.toISOString() ?? null,
            sampleCount: r.sampleCount,
            trendPerHour: r.trendPerHour,
            hoursToThreshold: r.hoursToThreshold,
            etaAt: r.etaAt?.toISOString() ?? null,
            message: r.message,
            sensorName: r.sensorName,
            plantationId: r.plantationId,
            model: r.model,
        };
    }
);
