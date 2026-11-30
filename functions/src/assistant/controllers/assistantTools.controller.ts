import type { ToolAction } from "genkit";
import { HidrometerHistoryService } from "../../hidrometer/services/hidrometerHistory.service";
import { IrrigationHistoryService } from "../../irrigation/services/irrigationHistory.service";
import { MoistureForecastService } from "../../moisture/services/moistureForecast.service";
import { PlantationService } from "../../plantations/services/plantation.service";
import { SensorService } from "../../sensors/services/sensor.service";
import { GenkitInstance } from "../genkit";
import { ASSISTANT_TOOLS } from "../models/assistantTools.models";
import { PageLinkService } from "../services/pageLink.service";
import { SupportService } from "../services/support.service";

export class AssistantToolsController {
    constructor(
        private readonly plantationService: PlantationService,
        private readonly sensorService: SensorService,
        private readonly moistureForecastService: MoistureForecastService,
        private readonly hidrometerHistoryService: HidrometerHistoryService,
        private readonly irrigationHistoryService: IrrigationHistoryService,
        private readonly supportService: SupportService,
        private readonly pageLinkService: PageLinkService
    ) {}

    createTools(ai: GenkitInstance): ToolAction[] {
        const t = ASSISTANT_TOOLS;
        return [
            ai.defineTool(t.listarPlantacoes, async (_input, { context }) =>
                this.plantationService.getPlantations(this.requireUid(context))
            ),
            ai.defineTool(t.statusSensores, async (input, { context }) =>
                this.sensorService.getSensors(this.requireUid(context), input.plantationId)
            ),
            ai.defineTool(t.previsaoUmidade, async (input, { context }) => {
                const r = await this.moistureForecastService.forecastForSensor(this.requireUid(context), input.sensorId);
                return {
                    status: r.status,
                    lastValue: r.lastValue,
                    sampleCount: r.sampleCount,
                    hoursToThreshold: r.hoursToThreshold,
                    message: r.message,
                };
            }),
            ai.defineTool(t.historicoHidrometro, async (input, { context }) => {
                const list = await this.hidrometerHistoryService.getReadings(this.requireUid(context), input.readerId);
                return list.map((r) => ({ ...r, capturedAt: r.capturedAt.toISOString() }));
            }),
            ai.defineTool(t.necessidadeIrrigacao, async (input, { context }) => {
                const list = await this.irrigationHistoryService.getHistory(this.requireUid(context), input.plantationId);
                return list.map((h) => ({ ...h, date: h.date.toISOString() }));
            }),
            ai.defineTool(t.criarChamadoDev, async (input, { context }) => {
                const id = await this.supportService.createDevReport(this.requireUid(context), input);
                return { id, mensagem: "Chamado registrado para a equipe de desenvolvimento." };
            }),
            ai.defineTool(t.criarSolicitacaoAtendimento, async (input, { context }) => {
                const id = await this.supportService.createSupportTicket(this.requireUid(context), input);
                return { id, mensagem: "Solicitação registrada. Um atendente entrará em contato." };
            }),
            ai.defineTool(t.linkDaPagina, async (input) => this.pageLinkService.findPage(input.intencao)),
        ];
    }

    private requireUid(context: Record<string, any> | undefined): string {
        const uid = context?.auth?.uid;
        if (!uid) throw new Error("Usuário não autenticado.");
        return uid;
    }
}
