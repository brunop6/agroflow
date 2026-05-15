import { Injectable } from '@angular/core';
import { Plantation } from '../../plantations/models/plantation.model';
import { PlantationIrrigation } from '../../plantations/models/irrigation.model';
import {
  HistoryChartDataset,
  HistoryChartModel,
  HistoryPieModel,
  HistoryRawRecord,
  HistoryViewState,
} from '../models/aggregated-history.model';

@Injectable({
  providedIn: 'root',
})
export class HistoryAggregationService {
  private readonly chartColors = [
    '#0f766e',
    '#1d4ed8',
    '#b45309',
    '#7c3aed',
    '#047857',
    '#be123c',
    '#334155',
    '#ca8a04',
  ];

  buildDetailedViewState(
    plantation: Plantation,
    irrigations: PlantationIrrigation[],
    records: HistoryRawRecord[],
    selectedRange: { start: Date; end: Date }
  ): HistoryViewState {
    const orderedIrrigations = this.orderIrrigations(irrigations);
    const irrigationCatalog = this.buildIrrigationCatalog(orderedIrrigations);
    const dayKeys = this.collectDayKeys(records);
    const dailyTotals = this.buildDetailedDailyTotals(records, irrigationCatalog, dayKeys);

    return {
      mode: 'detailed',
      title: `Detalhada - ${plantation.name}`,
      subtitle: `${this.formatDateLabel(selectedRange.start)} a ${this.formatDateLabel(selectedRange.end)} | ${orderedIrrigations.length} sistemas`,
      chart: {
        labels: dayKeys.map((key) => this.formatLabelFromKey(key)),
        datasets: dailyTotals.datasets,
      },
      pie: {
        labels: Array.from(dailyTotals.perIrrigationEffectiveTotals.keys()),
        values: Array.from(dailyTotals.perIrrigationEffectiveTotals.values()),
        colors: Array.from(dailyTotals.perIrrigationEffectiveTotals.keys()).map((_, index) => this.resolveColor(index)),
      },
      summaryCards: [
        { label: 'Plantação', value: plantation.name },
        { label: 'Sistemas', value: String(orderedIrrigations.length) },
        { label: 'Necessidade efetiva', value: `${this.formatMm(dailyTotals.totalEffective)} mm` },
      ],
    };
  }

  buildObjectiveViewState(
    plantation: Plantation,
    records: HistoryRawRecord[],
    selectedRange: { start: Date; end: Date }
  ): HistoryViewState {
    const dayKeys = this.collectDayKeys(records);
    const dailyTotals = this.buildObjectiveDailyTotals(records, dayKeys);

    return {
      mode: 'objective',
      title: `Objetiva - ${plantation.name}`,
      subtitle: `${this.formatDateLabel(selectedRange.start)} a ${this.formatDateLabel(selectedRange.end)} | visão consolidada por dia`,
      chart: {
        labels: dayKeys.map((key) => this.formatLabelFromKey(key)),
        datasets: [
          this.createDataset('Média da necessidade de irrigação', dailyTotals.averageGross, 'bar', this.resolveColor(1), this.resolveColor(1, 0.35), 'y', 2),
          this.createDataset('Média da chuva efetiva', dailyTotals.averageRain, 'bar', this.resolveColor(4), this.resolveColor(4, 0.35), 'y', 3),
          this.createDataset('Soma da necessidade efetiva', dailyTotals.totalEffective, 'line', this.resolveColor(0), 'transparent', 'y1', 1, true),
        ],
      },
      summaryCards: [
        { label: 'Plantação', value: plantation.name },
        { label: 'Necessidade média', value: `${this.formatMm(dailyTotals.averageGrossTotal)} mm` },
        { label: 'Necessidade efetiva total', value: `${this.formatMm(dailyTotals.totalEffectiveTotal)} mm` },
      ],
    };
  }

  buildOverviewViewState(
    plantations: Plantation[],
    records: HistoryRawRecord[],
    selectedRange: { start: Date; end: Date }
  ): HistoryViewState {
    const dayKeys = this.collectDayKeys(records);
    const dailyTotals = this.buildOverviewDailyTotals(plantations, records, dayKeys);

    return {
      mode: 'overview',
      title: 'Visão geral',
      subtitle: `${this.formatDateLabel(selectedRange.start)} a ${this.formatDateLabel(selectedRange.end)} | ${plantations.length} plantações`,
      chart: {
        labels: dayKeys.map((key) => this.formatLabelFromKey(key)),
        datasets: dailyTotals.datasets,
      },
      pie: {
        labels: dailyTotals.plantationNames,
        values: dailyTotals.plantationTotals,
        colors: dailyTotals.plantationNames.map((_, index) => this.resolveColor(index)),
      },
      summaryCards: [
        { label: 'Plantações selecionadas', value: String(plantations.length) },
        { label: 'Necessidade total', value: `${this.formatMm(dailyTotals.totalEffective)} mm` },
        { label: 'Média diária geral', value: `${this.formatMm(dailyTotals.totalAverageDaily)} mm` },
      ],
    };
  }

  private orderIrrigations(irrigations: PlantationIrrigation[]): PlantationIrrigation[] {
    return [...irrigations].sort((left, right) => {
      const typeCompare = String(left.irrigationType).localeCompare(String(right.irrigationType), 'pt-BR');
      if (typeCompare !== 0) {
        return typeCompare;
      }

      const createdCompare = left.createdAt.getTime() - right.createdAt.getTime();
      if (createdCompare !== 0) {
        return createdCompare;
      }

      return left.id.localeCompare(right.id);
    });
  }

  private buildIrrigationCatalog(irrigations: PlantationIrrigation[]): Map<string, { label: string; type: string }> {
    const typeCounts = new Map<string, number>();
    for (const irrigation of irrigations) {
      const type = String(irrigation.irrigationType);
      typeCounts.set(type, (typeCounts.get(type) ?? 0) + 1);
    }

    const typeOccurrences = new Map<string, number>();
    const catalog = new Map<string, { label: string; type: string }>();

    for (const irrigation of irrigations) {
      const type = String(irrigation.irrigationType);
      const occurrence = (typeOccurrences.get(type) ?? 0) + 1;
      typeOccurrences.set(type, occurrence);
      const totalCount = typeCounts.get(type) ?? 0;
      const label = totalCount > 1 ? `${type} ${occurrence}` : type;
      catalog.set(irrigation.id, { label, type });
    }

    return catalog;
  }

  private collectDayKeys(records: HistoryRawRecord[]): string[] {
    const uniqueKeys = new Set<string>();

    for (const record of records) {
      uniqueKeys.add(this.getLocalDayKey(record.date));
    }

    return Array.from(uniqueKeys).sort();
  }

  private buildDetailedDailyTotals(
    records: HistoryRawRecord[],
    irrigationCatalog: Map<string, { label: string; type: string }>,
    dayKeys: string[]
  ): {
    datasets: HistoryChartDataset[];
    perIrrigationEffectiveTotals: Map<string, number>;
    totalEffective: number;
  } {
    const perDayByIrrigation = new Map<string, Map<string, { gross: number; rain: number; effective: number }>>();
    const perIrrigationEffectiveTotals = new Map<string, number>();

    for (const key of dayKeys) {
      perDayByIrrigation.set(key, new Map<string, { gross: number; rain: number; effective: number }>());
    }

    for (const record of records) {
      const dayKey = this.getLocalDayKey(record.date);
      const dayBucket = perDayByIrrigation.get(dayKey) ?? new Map<string, { gross: number; rain: number; effective: number }>();
      perDayByIrrigation.set(dayKey, dayBucket);

      for (const item of record.data) {
        const catalog = irrigationCatalog.get(item.irrigationId);
        const label = catalog?.label ?? item.irrigationId;
        const gross = Number(item.irrigationNeeds ?? 0);
        const rain = Number(item.effectiveRain ?? 0);
        const effective = Math.max(0, gross - rain);
        const current = dayBucket.get(label) ?? { gross: 0, rain: 0, effective: 0 };

        current.gross += gross;
        current.rain += rain;
        current.effective += effective;
        dayBucket.set(label, current);
        perIrrigationEffectiveTotals.set(label, (perIrrigationEffectiveTotals.get(label) ?? 0) + effective);
      }
    }

    const labels = Array.from(perIrrigationEffectiveTotals.keys());
    const datasets: HistoryChartDataset[] = [];

    labels.forEach((label, index) => {
      const baseColor = this.resolveColor(index);
      datasets.push(
        this.createDataset(`${label} - Necessidade bruta`, dayKeys.map((key) => perDayByIrrigation.get(key)?.get(label)?.gross ?? 0), 'bar', baseColor, this.resolveColor(index, 0.28), 'y', 3),
        this.createDataset(`${label} - Chuva efetiva`, dayKeys.map((key) => perDayByIrrigation.get(key)?.get(label)?.rain ?? 0), 'bar', this.resolveColor(index + 2), this.resolveColor(index + 2, 0.28), 'y', 4),
        this.createDataset(`${label} - Necessidade efetiva`, dayKeys.map((key) => perDayByIrrigation.get(key)?.get(label)?.effective ?? 0), 'line', baseColor, 'transparent', 'y1', 1, true)
      );
    });

    return {
      datasets,
      perIrrigationEffectiveTotals,
      totalEffective: Array.from(perIrrigationEffectiveTotals.values()).reduce((sum, value) => sum + value, 0),
    };
  }

  private buildObjectiveDailyTotals(
    records: HistoryRawRecord[],
    dayKeys: string[]
  ): { averageGross: number[]; averageRain: number[]; totalEffective: number[]; averageGrossTotal: number; totalEffectiveTotal: number } {
    const dayStats = new Map<string, { gross: number; rain: number; effective: number; count: number }>();

    for (const key of dayKeys) {
      dayStats.set(key, { gross: 0, rain: 0, effective: 0, count: 0 });
    }

    for (const record of records) {
      const dayKey = this.getLocalDayKey(record.date);
      const dayStat = dayStats.get(dayKey) ?? { gross: 0, rain: 0, effective: 0, count: 0 };

      for (const item of record.data) {
        const gross = Number(item.irrigationNeeds ?? 0);
        const rain = Number(item.effectiveRain ?? 0);
        const effective = Math.max(0, gross - rain);

        dayStat.gross += gross;
        dayStat.rain += rain;
        dayStat.effective += effective;
        dayStat.count += 1;
      }

      dayStats.set(dayKey, dayStat);
    }

    const averageGross = dayKeys.map((key) => {
      const stat = dayStats.get(key);
      return stat && stat.count > 0 ? stat.gross / stat.count : 0;
    });
    const averageRain = dayKeys.map((key) => {
      const stat = dayStats.get(key);
      return stat && stat.count > 0 ? stat.rain / stat.count : 0;
    });
    const totalEffective = dayKeys.map((key) => dayStats.get(key)?.effective ?? 0);

    return {
      averageGross,
      averageRain,
      totalEffective,
      averageGrossTotal: averageGross.reduce((sum, value) => sum + value, 0),
      totalEffectiveTotal: totalEffective.reduce((sum, value) => sum + value, 0),
    };
  }

  private buildOverviewDailyTotals(
    plantations: Plantation[],
    records: HistoryRawRecord[],
    dayKeys: string[]
  ): {
    datasets: HistoryChartDataset[];
    plantationNames: string[];
    plantationTotals: number[];
    totalEffective: number;
    totalAverageDaily: number;
  } {
    const plantationMap = new Map(plantations.map((plantation) => [plantation.id, plantation.name]));
    const plantationDayTotals = new Map<string, Map<string, number>>();
    const plantationTotals = new Map<string, number>();

    for (const plantation of plantations) {
      plantationDayTotals.set(plantation.id, new Map<string, number>());
      plantationTotals.set(plantation.id, 0);
    }

    const dayTotals = new Map<string, number>();
    for (const key of dayKeys) {
      dayTotals.set(key, 0);
    }

    for (const record of records) {
      const dayKey = this.getLocalDayKey(record.date);
      const plantationDay = plantationDayTotals.get(record.plantationId) ?? new Map<string, number>();
      plantationDayTotals.set(record.plantationId, plantationDay);

      for (const item of record.data) {
        const effective = Math.max(0, Number(item.irrigationNeeds ?? 0) - Number(item.effectiveRain ?? 0));
        plantationDay.set(dayKey, (plantationDay.get(dayKey) ?? 0) + effective);
        plantationTotals.set(record.plantationId, (plantationTotals.get(record.plantationId) ?? 0) + effective);
        dayTotals.set(dayKey, (dayTotals.get(dayKey) ?? 0) + effective);
      }
    }

    const datasets: HistoryChartDataset[] = plantations.map((plantation, index) =>
      this.createDataset(
        plantationMap.get(plantation.id) ?? plantation.name,
        dayKeys.map((key) => plantationDayTotals.get(plantation.id)?.get(key) ?? 0),
        'line',
        this.resolveColor(index),
        'transparent',
        'y',
        1,
        true
      )
    );

    datasets.push(
      this.createDataset(
        'Somatório total diário',
        dayKeys.map((key) => dayTotals.get(key) ?? 0),
        'bar',
        '#0f172a',
        'rgba(15, 23, 42, 0.45)',
        'y1',
        2
      )
    );

    const plantationNames = plantations.map((plantation) => plantationMap.get(plantation.id) ?? plantation.name);
    const plantationValues = plantations.map((plantation) => plantationTotals.get(plantation.id) ?? 0);
    const totalEffective = plantationValues.reduce((sum, value) => sum + value, 0);

    return {
      datasets,
      plantationNames,
      plantationTotals: plantationValues,
      totalEffective,
      totalAverageDaily: dayKeys.length > 0 ? totalEffective / dayKeys.length : 0,
    };
  }

  private createDataset(
    label: string,
    data: number[],
    type: 'bar' | 'line',
    borderColor: string,
    backgroundColor: string,
    yAxisID: string,
    order: number,
    fill = false
  ): HistoryChartDataset {
    return {
      label,
      data,
      type,
      borderColor,
      backgroundColor,
      borderWidth: 2,
      yAxisID,
      order,
      fill,
      tension: type === 'line' ? 0.32 : 0,
      pointRadius: type === 'line' ? 3 : 0,
      pointHoverRadius: type === 'line' ? 4 : 0,
    };
  }

  private getLocalDayKey(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  private formatLabelFromKey(key: string): string {
    const [year, month, day] = key.split('-').map((value) => Number(value));
    const date = new Date(year, month - 1, day);
    return this.formatDateLabel(date);
  }

  private formatDateLabel(date: Date): string {
    return new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: '2-digit',
    }).format(date);
  }

  private formatMm(value: number): string {
    return new Intl.NumberFormat('pt-BR', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }).format(value);
  }

  private resolveColor(index: number, alpha = 1): string {
    const color = this.chartColors[index % this.chartColors.length];
    return this.toRgba(color, alpha);
  }

  private toRgba(color: string, alpha: number): string {
    const hex = color.replace('#', '');
    const normalized = hex.length === 3 ? hex.split('').map((char) => char + char).join('') : hex;
    const red = Number.parseInt(normalized.slice(0, 2), 16);
    const green = Number.parseInt(normalized.slice(2, 4), 16);
    const blue = Number.parseInt(normalized.slice(4, 6), 16);
    return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
  }
}
