import * as logger from "firebase-functions/logger";
import { HttpRequest, HttpResponse } from "../../shared/http";
import { EmptyImageError, ReaderRejectedError } from "../models/hidrometer.models";
import { DigitRecognitionService } from "../services/digitRecognition.service";
import { HidrometerReadingService } from "../services/hidrometerReading.service";

export class HidrometerController {
    constructor(
        private readonly hidrometerReadingService: HidrometerReadingService,
        private readonly digitRecognitionService: DigitRecognitionService,
        private readonly getIngestKey: () => string | undefined
    ) {}

    async receiveImage(req: HttpRequest, res: HttpResponse): Promise<void> {
        if (req.method === "GET") {
            res.status(200).json({ status: "ok", ...this.digitRecognitionService.modelInfo() });
            return;
        }
        if (req.method !== "POST") {
            res.status(405).json({ error: "use POST com o JPEG no corpo (image/jpeg)" });
            return;
        }

        const readerId = String(req.get("X-Reader-Id") || "").trim();
        const readerKey = String(req.get("X-Reader-Key") || "").trim();
        if (!readerKey) {
            res.status(401).json({ error: "falta o header X-Reader-Key" });
            return;
        }

        try {
            const result = await this.hidrometerReadingService.ingestImage({
                readerKey,
                readerId,
                jpeg: req.rawBody ?? (Buffer.isBuffer(req.body) ? req.body : undefined),
                capturedAtHeader: req.get("X-Captured-At"),
                eventHeader: req.get("X-Reader-Event"),
                irrigationRunHeader: req.get("X-Irrigation-Run"),
                readerMac: req.get("X-Reader-Mac") || null,
                centralId: req.get("X-Central-Id") || null,
            });

            res.status(200).json({
                evento: result.event,
                litros_regagem: result.irrigationLiters,
                leitura: result.ai.leitura,
                digitos: result.ai.digitos,
                confiancas: result.ai.confiancas,
                confianca_min: result.ai.confiancaMin,
                alerta: result.alert,
                valor: result.reading.readingValue,
                consumo: result.reading.consumption,
                id: result.reading.id,
            });
        } catch (error) {
            this.replyError(res, "receiveHidrometerImage:", error);
        }
    }

    async receiveReading(req: HttpRequest, res: HttpResponse): Promise<void> {
        if (req.method !== "POST") {
            res.status(405).json({ error: "Método não permitido" });
            return;
        }

        const ingestKey = this.getIngestKey();
        if (ingestKey && req.get("X-Ingest-Key") !== ingestKey) {
            res.status(401).json({ error: "chave de ingestão inválida" });
            return;
        }

        const body = (req.body || {}) as Record<string, any>;
        const readerIp = String(body.readerIp || "").trim();
        if (!readerIp) {
            res.status(400).json({ error: "readerIp é obrigatório" });
            return;
        }

        try {
            const out = await this.hidrometerReadingService.ingestReading({ readerIp, body });
            res.status(200).json({ success: true, ...out });
        } catch (error) {
            this.replyError(res, "receiveHidrometerReading:", error);
        }
    }

    private replyError(res: HttpResponse, label: string, error: unknown): void {
        if (error instanceof ReaderRejectedError) {
            res.status(403).json(error.body);
            return;
        }
        if (error instanceof EmptyImageError) {
            res.status(400).json({ error: error.message });
            return;
        }
        logger.error(label, error);
        res.status(500).json({ error: String(error) });
    }
}
