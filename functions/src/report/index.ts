/**
 * report/index.ts -- generatePlantationReport: PDF do relatório de uma
 * plantação (dados agronômicos + previsão de umidade + histórico de
 * irrigação), devolvido como base64 direto no callable (sem Cloud Storage --
 * o relatório é pequeno e gerado on-demand, não precisa de link persistente).
 */
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getPlantationById, getSensors, getIrrigationHistory, forecastForSensor } from "../assistant/data";
import { buildPlantationReportPdf, SensorForecastSection } from "./pdf";

export const generatePlantationReport = onCall(
    // 512MiB/60s: a previsão de cada sensor pode carregar o modelo ONNX
    // (onnxruntime-node), que não cabe nos 256MiB padrão -- mesmo motivo do
    // receiveHidrometerImage.
    { region: "southamerica-east1", memory: "512MiB", timeoutSeconds: 60, invoker: "public" },
    async (request) => {
        const uid = request.auth?.uid;
        if (!uid) throw new HttpsError("unauthenticated", "Faça login novamente.");

        const plantationId = request.data?.plantationId;
        if (!plantationId || typeof plantationId !== "string") {
            throw new HttpsError("invalid-argument", "plantationId é obrigatório.");
        }

        const plantation = await getPlantationById(uid, plantationId);
        if (!plantation) {
            throw new HttpsError("not-found", "Plantação não encontrada.");
        }

        const sensors = await getSensors(uid, plantationId);
        const moistureSensors = sensors.filter((s) => !s.isCentral);

        const sensorForecasts: SensorForecastSection[] = await Promise.all(
            moistureSensors.map(async (sensor) => ({
                sensorName: sensor.name || sensor.id,
                forecast: await forecastForSensor(uid, sensor.id),
            }))
        );

        const irrigationHistory = await getIrrigationHistory(uid, plantationId, 15);

        const pdfBuffer = await buildPlantationReportPdf({
            plantation,
            sensorForecasts,
            irrigationHistory,
            generatedAt: new Date(),
        });

        return {
            fileName: `relatorio-${plantation.name || plantationId}.pdf`.replace(/\s+/g, "-"),
            pdfBase64: pdfBuffer.toString("base64"),
        };
    }
);
