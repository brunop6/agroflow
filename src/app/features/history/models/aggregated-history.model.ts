export type AggregationLevel = 'daily' | 'weekly' | 'monthly';

export interface IrrigationTypeMetrics {
  irrigationType: string;
  totalNeeds: number;
  count: number;
}

export interface AggregatedHistoryRecord {
  plantationId: string;
  date: string; // ISO date string for the aggregation period
  aggregationLevel: AggregationLevel;
  totalNeedsGrossMm: number;
  totalNeedsEffectiveMm: number;
  totalRainfallMm: number;
  irrigationTypeBreakdown: IrrigationTypeMetrics[];
}

export interface HistoryFilterOptions {
  plantationIds: string[];
  dateRange: { start: string; end: string };
  aggregationLevel: AggregationLevel;
}

export interface ChartDataPoint {
  label: string;
  grossNeeds: number;
  effectiveNeeds: number;
  rainfall: number;
}
