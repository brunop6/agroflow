import { Component, ChangeDetectionStrategy, signal, computed, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { LineChartComponent } from '../../components/line-chart/line-chart.component';
import { BarChartComponent } from '../../components/bar-chart/bar-chart.component';
import { PieChartComponent } from '../../components/pie-chart/pie-chart.component';
import { HistoryTableComponent } from '../../components/history-table/history-table.component';
import { PlantationService } from '../../../plantations/services/plantation.service';
import { HistoryDataService } from '../../services/history-data.service';
import { HistoryAggregationService } from '../../services/history-aggregation.service';
import { AggregationLevel, ChartDataPoint } from '../../models/aggregated-history.model';

@Component({
  selector: 'app-history-page',
  imports: [CommonModule, LineChartComponent, BarChartComponent, PieChartComponent, HistoryTableComponent],
  templateUrl: './history.page.html',
  styleUrls: ['./history.page.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HistoryPage {
  private readonly plantationService = inject(PlantationService);
  private readonly dataService = inject(HistoryDataService);
  private readonly aggregationService = inject(HistoryAggregationService);

  availablePlantations = this.plantationService.plantations;
  // Computed array to avoid calling service functions directly in template
  plantationsArray = computed(() => this.availablePlantations());
  selectedPlantationIds = signal<string[]>([]);

  dateRange = signal<{ start: Date; end: Date }>({ start: new Date(Date.now() - 1000 * 60 * 60 * 24 * 30), end: new Date() });
  aggregationLevel = signal<AggregationLevel>('daily');
  isLoading = signal(false);
  aggregatedData = signal<any[]>([]);
  chartData = signal<ChartDataPoint[]>([]);
  irrigationTypeMetrics = signal<any[]>([]);
  errorMessage = signal<string | null>(null);

  isFilterValid = computed(() => this.selectedPlantationIds().length > 0 && this.dateRange().start < this.dateRange().end);

  totalGrossNeeds = computed(() => this.aggregatedData().reduce((s, r) => s + (r.totalNeedsGrossMm ?? 0), 0));
  totalEffectiveNeeds = computed(() => this.aggregatedData().reduce((s, r) => s + (r.totalNeedsEffectiveMm ?? 0), 0));
  hasResults = computed(() => this.aggregatedData().length > 0);

  constructor() {
    // preload plantations and default to all available ones so the first load works immediately
    this.plantationService.loadUserPlantations().subscribe({
      next: (plantations) => {
        if (plantations.length > 0 && this.selectedPlantationIds().length === 0) {
          this.selectedPlantationIds.set(plantations.map((plantation) => plantation.id));
        }
      },
      error: () => {
        this.errorMessage.set('Não foi possível carregar as plantações do usuário.');
      },
    });
  }

  async loadHistoricalData() {
    if (!this.isFilterValid()) {
      this.errorMessage.set('Selecione ao menos uma plantação e um intervalo de datas válido.');
      return;
    }

    const start = this.dateRange().start;
    const end = this.dateRange().end;
    console.log('Data range selected:', start, end);
    const isValidDate = (d: any) => d instanceof Date && !Number.isNaN(d.getTime());
    if (!isValidDate(start) || !isValidDate(end)) {
      this.errorMessage.set('Intervalo de datas inválido. Verifique os campos de data.');
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set(null);

    try {
      const ids = this.selectedPlantationIds();
      const startIso = start.toISOString();
      const endIso = end.toISOString();

      const records = await this.dataService.fetchRecordsForPlantations(ids, startIso, endIso);

      const aggregated = this.aggregationService.aggregateHistoryData(records, {
        plantationIds: ids,
        dateRange: { start: startIso, end: endIso },
        aggregationLevel: this.aggregationLevel(),
      });

      this.aggregatedData.set(aggregated);
      this.chartData.set(this.aggregationService.buildChartDataPoints(aggregated));
      this.irrigationTypeMetrics.set(this.aggregationService.buildIrrigationTypeBreakdown(records));
    } catch (err: any) {
      console.error(err);
      this.errorMessage.set(err?.message ?? 'Error loading history data');
    } finally {
      this.isLoading.set(false);
    }
  }

  onPlantationToggle(plantationId: string) {
    const set = new Set(this.selectedPlantationIds());
    if (set.has(plantationId)) set.delete(plantationId);
    else set.add(plantationId);
    this.selectedPlantationIds.set(Array.from(set));
  }

  onDateRangeChange(start: Date, end: Date) {
    this.dateRange.set({ start, end });
  }

  onAggregationLevelChange(level: string | AggregationLevel) {
    this.aggregationLevel.set(level as AggregationLevel);
  }

  onStartDateInput(event: Event) {
    const v = (event.target as HTMLInputElement).value;
    const parsed = v ? this.parseDateFromInput(v) : this.dateRange().start;
    if (parsed) this.onDateRangeChange(parsed, this.dateRange().end);
    else this.errorMessage.set('Data inicial inválida. Use o formato dd/MM/yyyy.');
  }

  onEndDateInput(event: Event) {
    const v = (event.target as HTMLInputElement).value;
    const parsed = v ? this.parseDateFromInput(v) : this.dateRange().end;
    if (parsed) this.onDateRangeChange(this.dateRange().start, parsed);
    else this.errorMessage.set('Data final inválida. Use o formato dd/MM/yyyy.');
  }

  private parseDateFromInput(value: string): Date | null {
    // Accept ISO-like inputs and also dd/MM/yyyy commonly used by localized pickers
    if (!value) return null;

    // If it looks like YYYY-MM-DD or YYYY/MM/DD, let Date handle it
    const isoMatch = /^\d{4}-\d{2}-\d{2}$/.test(value) || /^\d{4}\/\d{2}\/\d{2}$/.test(value);
    if (isoMatch) {
      const d = new Date(value);
      return Number.isNaN(d.getTime()) ? null : d;
    }

    // Handle dd/MM/yyyy or dd-MM-yyyy
    const parts = value.split(/[-\/]/);
    if (parts.length === 3) {
      // detect order: if first part has 4 digits, it's year-first
      if (parts[0].length === 4) {
        const y = Number(parts[0]);
        const m = Number(parts[1]);
        const day = Number(parts[2]);
        const d = new Date(y, m - 1, day);
        return Number.isNaN(d.getTime()) ? null : d;
      }
      // assume dd/MM/yyyy
      const day = Number(parts[0]);
      const month = Number(parts[1]);
      const year = Number(parts[2]);
      const d = new Date(year, month - 1, day);
      return Number.isNaN(d.getTime()) ? null : d;
    }

    // fallback to Date parsing
    const fallback = new Date(value);
    return Number.isNaN(fallback.getTime()) ? null : fallback;
  }

  generateCharts() {
    this.chartData.set(this.aggregationService.buildChartDataPoints(this.aggregatedData()));
  }
}
