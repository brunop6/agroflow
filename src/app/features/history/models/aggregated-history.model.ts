export type HistoryViewMode = 'overview' | 'objective' | 'detailed';

export type AggregationLevel = 'daily';

export interface HistoryRawIrrigationItem {
  irrigationId: string;
  irrigationNeeds: number;
  effectiveRain: number;
}

export interface HistoryRawRecord {
  id: string;
  plantationId: string;
  date: Date;
  data: HistoryRawIrrigationItem[];
  createdAt?: Date;
  updatedAt?: Date;
}

export interface HistoryIrrigationDefinition {
  irrigationId: string;
  irrigationType: string;
}

export interface HistoryPlantationContext {
  plantationId: string;
  plantationName: string;
  irrigations: HistoryIrrigationDefinition[];
}

export interface HistoryChartDataset {
  label: string;
  data: number[];
  type: 'bar' | 'line';
  backgroundColor: string;
  borderColor: string;
  borderWidth?: number;
  yAxisID?: string;
  stack?: string;
  order?: number;
  fill?: boolean;
  tension?: number;
  pointRadius?: number;
  pointHoverRadius?: number;
}

export interface HistoryChartModel {
  labels: string[];
  datasets: HistoryChartDataset[];
}

export interface HistoryPieModel {
  labels: string[];
  values: number[];
  colors: string[];
}

export interface HistorySummaryCard {
  label: string;
  value: string;
}

export interface HistoryViewState {
  mode: HistoryViewMode;
  title: string;
  subtitle: string;
  chart: HistoryChartModel;
  pie?: HistoryPieModel;
  summaryCards: HistorySummaryCard[];
}
