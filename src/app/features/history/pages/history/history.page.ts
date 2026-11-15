import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { PlantationService } from '../../../plantations/services/plantation.service';
import { PlantationReportService } from '../../../plantations/services/plantation-report.service';
import { PlantationIrrigationService } from '../../../plantations/features/irrigations/services/plantation-irrigation.service';
import { Plantation } from '../../../plantations/models/plantation.model';
import { PlantationIrrigation } from '../../../plantations/models/irrigation.model';
import { HistoryDataService } from '../../services/history-data.service';
import { HistoryAggregationService } from '../../services/history-aggregation.service';
import {
  AggregationLevel,
  HistoryViewMode,
  HistoryViewState,
} from '../../models/aggregated-history.model';
import { HistoryMixedChartComponent } from '../../components/history-mixed-chart/history-mixed-chart.component';
import { HistoryPieComponent } from '../../components/history-pie/history-pie.component';

@Component({
  selector: 'app-history-page',
  imports: [CommonModule, HistoryMixedChartComponent, HistoryPieComponent],
  templateUrl: './history.page.html',
  styleUrl: './history.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HistoryPage implements OnInit {
  private readonly plantationService = inject(PlantationService);
  private readonly dataService = inject(HistoryDataService);
  private readonly aggregationService = inject(HistoryAggregationService);
  private readonly plantationIrrigationService = inject(PlantationIrrigationService);
  private readonly report = inject(PlantationReportService);

  availablePlantations = this.plantationService.plantations;
  readonly plantationsArray = computed(() => this.availablePlantations());
  readonly activeView = signal<HistoryViewMode>('overview');
  selectedPlantationIds = signal<string[]>([]);
  readonly currentViewData = signal<HistoryViewState | null>(null);
  readonly isLoadingPlantations = signal(false);
  readonly isLoadingHistory = signal(false);

  readonly dateRange = signal<{ start: Date; end: Date }>({
    start: new Date(Date.now() - 1000 * 60 * 60 * 24 * 30),
    end: new Date(),
  });
  readonly aggregationLevel = signal<AggregationLevel>('daily');
  errorMessage = signal<string | null>(null);
  readonly isGeneratingReport = signal(false);

  readonly isOverviewView = computed(() => this.activeView() === 'overview');
  readonly isObjectiveView = computed(() => this.activeView() === 'objective');
  readonly isDetailedView = computed(() => this.activeView() === 'detailed');
  readonly isLoading = computed(() => this.isLoadingPlantations() || this.isLoadingHistory());
  readonly selectedPlantations = computed(() =>
    this.availablePlantations().filter((plantation) => this.selectedPlantationIds().includes(plantation.id))
  );
  readonly selectedPlantation = computed(() => this.selectedPlantations()[0] ?? null);
  readonly selectedPlantationCount = computed(() => this.selectedPlantationIds().length);
  readonly selectedPlantationLabel = computed(() => {
    if (this.isOverviewView()) {
      return `${this.selectedPlantationCount()} selecionadas`;
    }

    return this.selectedPlantation()?.name ?? 'Nenhuma seleção';
  });
  readonly selectionModeLabel = computed(() => (this.isOverviewView() ? 'Seleção múltipla' : 'Seleção única'));

  readonly tabs: Array<{ id: HistoryViewMode; label: string; description: string }> = [
    { id: 'overview', label: 'Visão Geral', description: 'Consumo consolidado das plantações' },
    { id: 'objective', label: 'Objetiva', description: 'Resumo diário da plantação selecionada' },
    { id: 'detailed', label: 'Detalhada', description: 'Séries por sistema de irrigação' },
  ];

  readonly aggregationOptions = [{ value: 'daily' as const, label: 'Diário' }];

  ngOnInit(): void {
    this.isLoadingPlantations.set(true);

    this.plantationService.loadUserPlantations().subscribe({
      next: (plantations) => {
        this.ensureSelectionForView(plantations);
        this.isLoadingPlantations.set(false);
      },
      error: () => {
        this.errorMessage.set('Não foi possível carregar as plantações do usuário.');
        this.isLoadingPlantations.set(false);
      },
    });
  }

  setActiveView(view: HistoryViewMode): void {
    this.activeView.set(view);
    this.errorMessage.set(null);
    this.currentViewData.set(null);
    this.conformSelectionToView(view, this.availablePlantations());
  }

  async loadHistoricalData() {
    const plantations = this.selectedPlantations();
    const validationError = this.validateFilters(plantations);
    if (validationError) {
      this.errorMessage.set(validationError);
      return;
    }

    const start = this.dateRange().start;
    const end = this.dateRange().end;
    this.isLoadingHistory.set(true);
    this.errorMessage.set(null);

    try {
      const records = await this.dataService.fetchRecordsForPlantations(
        plantations.map((plantation) => plantation.id),
        start,
        end
      );

      if (this.isDetailedView()) {
        const selectedPlantation = plantations[0];
        if (!selectedPlantation) {
          throw new Error('Selecione uma plantação para a visualização detalhada.');
        }

        const irrigations = await firstValueFrom(
          this.plantationIrrigationService.loadPlantationIrrigations(selectedPlantation.id)
        );
        const plantationRecords = records.filter((record) => record.plantationId === selectedPlantation.id);

        this.currentViewData.set(
          this.aggregationService.buildDetailedViewState(selectedPlantation, irrigations, plantationRecords, {
            start,
            end,
          })
        );
      } else if (this.isObjectiveView()) {
        const selectedPlantation = plantations[0];
        if (!selectedPlantation) {
          throw new Error('Selecione uma plantação para a visualização objetiva.');
        }

        const plantationRecords = records.filter((record) => record.plantationId === selectedPlantation.id);

        this.currentViewData.set(
          this.aggregationService.buildObjectiveViewState(selectedPlantation, plantationRecords, { start, end })
        );
      } else {
        this.currentViewData.set(
          this.aggregationService.buildOverviewViewState(plantations, records, { start, end })
        );
      }
    } catch (error: unknown) {
      console.error(error);
      this.errorMessage.set(error instanceof Error ? error.message : 'Erro ao carregar o histórico.');
    } finally {
      this.isLoadingHistory.set(false);
    }
  }

  /** Baixa o relatório PDF de cada lavoura selecionada (um arquivo por lavoura). */
  async downloadReports(): Promise<void> {
    const plantations = this.selectedPlantations();
    if (!plantations.length || this.isGeneratingReport()) return;

    this.isGeneratingReport.set(true);
    this.errorMessage.set(null);
    try {
      for (const plantation of plantations) {
        await this.report.download(plantation.id);
      }
    } catch (error: any) {
      this.errorMessage.set(error.message);
    } finally {
      this.isGeneratingReport.set(false);
    }
  }

  onPlantationToggle(plantationId: string): void {
    if (this.isOverviewView()) {
      const nextSelection = new Set(this.selectedPlantationIds());
      if (nextSelection.has(plantationId)) {
        nextSelection.delete(plantationId);
      } else {
        nextSelection.add(plantationId);
      }

      this.selectedPlantationIds.set(Array.from(nextSelection));
    } else {
      this.selectedPlantationIds.set([plantationId]);
    }

    this.currentViewData.set(null);
    this.errorMessage.set(null);
  }

  onDateRangeChange(start: Date, end: Date): void {
    this.dateRange.set({ start, end });
    this.currentViewData.set(null);
    this.errorMessage.set(null);
  }

  onAggregationLevelChange(level: string | AggregationLevel): void {
    this.aggregationLevel.set(level as AggregationLevel);
  }

  onStartDateInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    const parsed = value ? this.parseDateInput(value) : null;

    if (!parsed) {
      this.errorMessage.set('Data inicial inválida.');
      return;
    }

    this.onDateRangeChange(parsed, this.dateRange().end);
  }

  onEndDateInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    const parsed = value ? this.parseDateInput(value) : null;

    if (!parsed) {
      this.errorMessage.set('Data final inválida.');
      return;
    }

    this.onDateRangeChange(this.dateRange().start, parsed);
  }

  trackPlantation(_: number, plantation: Plantation): string {
    return plantation.id;
  }

  trackTab(_: number, tab: { id: HistoryViewMode }): HistoryViewMode {
    return tab.id;
  }

  trackSummaryCard(_: number, card: { label: string }): string {
    return card.label;
  }

  private ensureSelectionForView(plantations: Plantation[]): void {
    if (plantations.length === 0) {
      this.selectedPlantationIds.set([]);
      return;
    }

    const currentSelection = plantations
      .map((plantation) => plantation.id)
      .filter((id) => this.selectedPlantationIds().includes(id));

    if (this.isOverviewView()) {
      this.selectedPlantationIds.set(
        currentSelection.length > 0 ? currentSelection : plantations.map((plantation) => plantation.id)
      );
      return;
    }

    this.selectedPlantationIds.set([currentSelection[0] ?? plantations[0].id]);
  }

  private conformSelectionToView(view: HistoryViewMode, plantations: Plantation[]): void {
    if (plantations.length === 0) {
      this.selectedPlantationIds.set([]);
      return;
    }

    if (view === 'overview') {
      if (this.selectedPlantationIds().length === 0) {
        this.selectedPlantationIds.set(plantations.map((plantation) => plantation.id));
      }

      return;
    }

    const selected = this.selectedPlantationIds().filter((id) =>
      plantations.some((plantation) => plantation.id === id)
    );
    this.selectedPlantationIds.set([selected[0] ?? plantations[0].id]);
  }

  private validateFilters(plantations: Plantation[]): string | null {
    if (plantations.length === 0) {
      return 'Selecione ao menos uma plantação.';
    }

    const start = this.dateRange().start;
    const end = this.dateRange().end;
    if (!this.isValidDate(start) || !this.isValidDate(end) || start > end) {
      return 'Intervalo de datas inválido. Verifique os campos selecionados.';
    }

    const dayCount = this.getInclusiveDayCount(start, end);
    const limit = this.getViewLimitDays(this.activeView());
    if (dayCount > limit) {
      return `O intervalo selecionado excede o limite desta visualização (${limit} dias).`;
    }

    if (!this.isOverviewView() && plantations.length !== 1) {
      return 'A visualização selecionada aceita apenas uma plantação.';
    }

    return null;
  }

  private getViewLimitDays(view: HistoryViewMode): number {
    if (view === 'overview') {
      return 365;
    }

    if (view === 'objective') {
      return 31;
    }

    return 15;
  }

  private getInclusiveDayCount(start: Date, end: Date): number {
    const startTime = this.startOfDay(start).getTime();
    const endTime = this.startOfDay(end).getTime();
    return Math.floor((endTime - startTime) / (1000 * 60 * 60 * 24)) + 1;
  }

  private isValidDate(date: Date): boolean {
    return date instanceof Date && !Number.isNaN(date.getTime());
  }

  private startOfDay(date: Date): Date {
    const normalized = new Date(date);
    normalized.setHours(0, 0, 0, 0);
    return normalized;
  }

  private parseDateInput(value: string): Date | null {
    const parsed = new Date(`${value}T00:00:00`);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
}
