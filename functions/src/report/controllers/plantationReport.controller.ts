import { CallableRequest, HttpsError } from "firebase-functions/v2/https";
import { requireAuth } from "../../shared/auth";
import { PlantationNotFoundError, PlantationReportResponse } from "../models/plantationReport.models";
import { PlantationReportService } from "../services/plantationReport.service";

export class PlantationReportController {
    constructor(private readonly plantationReportService: PlantationReportService) {}

    async generatePlantationReport(request: CallableRequest<unknown>): Promise<PlantationReportResponse> {
        const uid = requireAuth(request);

        const plantationId = (request.data as Record<string, unknown> | null)?.plantationId;
        if (!plantationId || typeof plantationId !== "string") {
            throw new HttpsError("invalid-argument", "plantationId é obrigatório.");
        }

        try {
            const report = await this.plantationReportService.generate(uid, plantationId);
            return { fileName: report.fileName, pdfBase64: report.pdf.toString("base64") };
        } catch (error) {
            if (error instanceof PlantationNotFoundError) throw new HttpsError("not-found", error.message);
            throw error;
        }
    }
}
