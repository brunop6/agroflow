/**
 * pdf.ts -- Monta o PDF do relatório de plantação com pdfkit.
 *
 * pdfkit desenha em um fluxo (stream) de bytes; aqui a gente acumula os
 * chunks num Buffer e devolve uma Promise, pra poder mandar o PDF inteiro
 * de volta num callable (ver index.ts) sem precisar de Cloud Storage.
 */
import type PDFKit from "pdfkit";
import { PlantationSummary, IrrigationHistoryEntry } from "../assistant/data";
import { MoistureForecast } from "../assistant/forecast";

// pdfkit precisa ser carregado sob demanda -- um require no topo do módulo
// (carrega as fontes embutidas de forma síncrona) é lento o bastante pra
// estourar o timeout de 10s do analisador de Cloud Functions no deploy
// (mesmo motivo pelo qual onnxruntime-node é lazy-required em hidrometer.ts
// e trainedForecast.ts).
let _PDFDocument: typeof PDFKit | null = null;
function PDFDocumentCtor(): typeof PDFKit {
    if (!_PDFDocument) _PDFDocument = require("pdfkit");
    return _PDFDocument as typeof PDFKit;
}

export interface SensorForecastSection {
    sensorName: string;
    forecast: MoistureForecast;
}

export interface PlantationReportInput {
    plantation: PlantationSummary;
    sensorForecasts: SensorForecastSection[];
    irrigationHistory: IrrigationHistoryEntry[];
    generatedAt: Date;
}

const STATUS_LABEL: Record<string, string> = {
    caindo: "Caindo",
    subindo: "Subindo",
    estavel: "Estável",
    sem_dados: "Sem dados",
};

function fmtDate(d: Date): string {
    return d.toLocaleString("pt-BR");
}

export function buildPlantationReportPdf(input: PlantationReportInput): Promise<Buffer> {
    const { plantation, sensorForecasts, irrigationHistory, generatedAt } = input;

    return new Promise((resolve, reject) => {
        const doc = new (PDFDocumentCtor())({ size: "A4", margin: 50 });
        const chunks: Buffer[] = [];
        doc.on("data", (chunk) => chunks.push(chunk));
        doc.on("end", () => resolve(Buffer.concat(chunks)));
        doc.on("error", reject);

        doc
            .fontSize(20)
            .fillColor("#2f7a4b")
            .text("AgroFlow", { continued: true })
            .fillColor("#111")
            .text(" -- Relatório de plantação");
        doc
            .fontSize(10)
            .fillColor("#666")
            .text(`Gerado em ${fmtDate(generatedAt)}`);
        doc.moveDown(1);

        doc.fontSize(14).fillColor("#111").text(plantation.name || "Plantação sem nome");
        doc.moveDown(0.3);
        doc
            .fontSize(10)
            .fillColor("#333")
            .text(`Kc base: ${plantation.baseKc ?? "-"}`)
            .text(`Umidade mínima: ${plantation.minMoisture ?? "-"}%`)
            .text(`Umidade máxima: ${plantation.maxMoisture ?? "-"}%`);
        doc.moveDown(1);

        doc.fontSize(14).fillColor("#111").text("Previsão de umidade do solo");
        doc.moveDown(0.3);
        if (sensorForecasts.length === 0) {
            doc.fontSize(10).fillColor("#666").text("Nenhum sensor de umidade vinculado a esta plantação.");
        }
        for (const section of sensorForecasts) {
            const f = section.forecast;
            const modelLabel = f.model === "fase2_treinado" ? "modelo treinado" : "estimativa estatística";
            doc
                .fontSize(11)
                .fillColor("#111")
                .text(`${section.sensorName} -- ${STATUS_LABEL[f.status] ?? f.status} (${modelLabel})`);
            doc
                .fontSize(9)
                .fillColor("#333")
                .text(f.message)
                .fillColor("#666")
                .text(
                    `Última leitura: ${f.lastValue != null ? f.lastValue.toFixed(1) + "%" : "-"}` +
                        (f.lastAt ? ` em ${fmtDate(f.lastAt)}` : "") +
                        ` -- ${f.sampleCount} amostra(s) usada(s)`
                );
            doc.moveDown(0.5);
        }
        doc.moveDown(0.5);

        doc.fontSize(14).fillColor("#111").text("Histórico de irrigação (mais recentes)");
        doc.moveDown(0.3);
        if (irrigationHistory.length === 0) {
            doc.fontSize(10).fillColor("#666").text("Sem histórico de irrigação registrado.");
        }
        for (const entry of irrigationHistory) {
            const needs = entry.data.reduce((s, d) => s + (d.irrigationNeeds ?? 0), 0);
            const rain = entry.data.reduce((s, d) => s + (d.effectiveRain ?? 0), 0);
            doc
                .fontSize(9)
                .fillColor("#333")
                .text(
                    `${fmtDate(entry.date)} -- necessidade de irrigação: ${needs.toFixed(1)} mm` +
                        ` -- chuva efetiva: ${rain.toFixed(1)} mm -- ${entry.data.length} sistema(s)`
                );
        }

        doc.end();
    });
}
