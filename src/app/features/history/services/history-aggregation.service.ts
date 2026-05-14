import { Injectable } from '@angular/core';
import {
  AggregatedHistoryRecord,
  ChartDataPoint,
  HistoryFilterOptions,
  IrrigationTypeMetrics,
  AggregationLevel,
} from '../models/aggregated-history.model';

@Injectable({
  providedIn: 'root',
})
export class HistoryAggregationService {
  constructor() {}

  aggregateHistoryData(records: any[], options: HistoryFilterOptions): AggregatedHistoryRecord[] {
    const filtered = records.filter((r) => options.plantationIds.includes(r.plantationId));
    const grouped = this.groupByDateAndAggregationLevel(filtered, options.aggregationLevel);
    return this.calculateAggregates(grouped, options.aggregationLevel);
  }

  groupByDateAndAggregationLevel(records: any[], level: AggregationLevel): Map<string, any[]> {
    const map = new Map<string, any[]>();

    for (const r of records) {
      const ts = this.getRecordTimestamp(r);
      if (!ts) {
        console.warn('Skipping record with invalid timestamp', r);
        continue;
      }
      let key = '';

      // Use local date components so grouping respects user's timezone (avoid UTC shift)
      if (level === 'daily') {
        const yyyy = ts.getFullYear();
        const mm = String(ts.getMonth() + 1).padStart(2, '0');
        const dd = String(ts.getDate()).padStart(2, '0');
        key = `${yyyy}-${mm}-${dd}`; // YYYY-MM-DD local
      } else if (level === 'weekly') {
        const wk = this.getIsoWeekLocal(ts);
        key = `${ts.getFullYear()}-W${String(wk).padStart(2, '0')}`;
      } else {
        // monthly (local)
        const mm = String(ts.getMonth() + 1).padStart(2, '0');
        key = `${ts.getFullYear()}-${mm}`;
      }

      const arr = map.get(key) ?? [];
      arr.push(r);
      map.set(key, arr);
    }

    return map;
  }

  private getRecordTimestamp(r: any): Date | null {
    if (!r) return null;
    const candidate = r.timestamp ?? r.date ?? r.time ?? r.ts ?? null;

    // Firestore Timestamp
    if (candidate && typeof candidate === 'object' && typeof candidate.toDate === 'function') {
      try {
        const d = candidate.toDate();
        return Number.isNaN(d.getTime()) ? null : d;
      } catch {
        return null;
      }
    }

    // numeric epoch
    if (typeof candidate === 'number') {
      const d = new Date(candidate);
      return Number.isNaN(d.getTime()) ? null : d;
    }

    // string handling: ISO yyyy-mm-dd or localized dd/MM/yyyy
    if (typeof candidate === 'string') {
      // ISO-like
      if (/^\d{4}-\d{2}-\d{2}/.test(candidate) || /^\d{4}\/\d{2}\/\d{2}/.test(candidate)) {
        const d = new Date(candidate);
        return Number.isNaN(d.getTime()) ? null : d;
      }

      const parts = candidate.split(/[-\/]/);
      if (parts.length === 3) {
        if (parts[0].length === 4) {
          const y = Number(parts[0]);
          const m = Number(parts[1]);
          const day = Number(parts[2]);
          const d = new Date(y, m - 1, day);
          return Number.isNaN(d.getTime()) ? null : d;
        }
        const day = Number(parts[0]);
        const month = Number(parts[1]);
        const year = Number(parts[2]);
        const d = new Date(year, month - 1, day);
        return Number.isNaN(d.getTime()) ? null : d;
      }

      const fallback = new Date(candidate);
      return Number.isNaN(fallback.getTime()) ? null : fallback;
    }

    // fallback to now if nothing else (but prefer null to avoid misleading grouping)
    return null;
  }

  calculateAggregates(groupedRecords: Map<string, any[]>, level: AggregationLevel): AggregatedHistoryRecord[] {
    const out: AggregatedHistoryRecord[] = [];

    for (const [period, items] of groupedRecords) {
      let totalGross = 0;
      let totalEffective = 0;
      let totalRain = 0;
      const irrigationMap = new Map<string, { total: number; count: number }>();

      for (const it of items) {
        // Records may have a `data[]` array with per-item metrics
        if (Array.isArray(it.data) && it.data.length > 0) {
          for (const item of it.data) {
            const grossItem = Number(item.irrigationNeeds ?? item.irrigationNeedsMm ?? item.needs ?? 0);
            const rainItem = Number(item.effectiveRain ?? item.rain ?? item.rainfall ?? 0);
            const effectiveItem = Number(item.effectiveNeeds ?? item.needsEffective ?? Math.max(0, grossItem - rainItem));

            totalGross += grossItem;
            totalRain += rainItem;
            totalEffective += effectiveItem;

            const type = item.irrigationId ?? item.irrigationType ?? 'unknown';
            const existing = irrigationMap.get(type) ?? { total: 0, count: 0 };
            existing.total += grossItem;
            existing.count += 1;
            irrigationMap.set(type, existing);
          }
        } else {
          const gross = Number(it.needsGrossMm ?? it.needsGross ?? it.irrigationNeeds ?? 0);
          const rain = Number(it.rainfallMm ?? it.rainfall ?? it.effectiveRain ?? 0);
          const effective = Number(it.needsEffectiveMm ?? it.needsEffective ?? Math.max(0, gross - rain));

          totalGross += gross;
          totalEffective += effective;
          totalRain += rain;

          const type = it.irrigationType ?? it.irrigationId ?? 'unknown';
          const existing = irrigationMap.get(type) ?? { total: 0, count: 0 };
          existing.total += gross;
          existing.count += 1;
          irrigationMap.set(type, existing);
        }
      }

      const breakdown: IrrigationTypeMetrics[] = [];
      for (const [type, val] of irrigationMap) {
        breakdown.push({ irrigationType: type, totalNeeds: val.total, count: val.count });
      }

      out.push({
        plantationId: items[0]?.plantationId ?? '',
        date: period,
        aggregationLevel: level,
        totalNeedsGrossMm: totalGross,
        totalNeedsEffectiveMm: totalEffective,
        totalRainfallMm: totalRain,
        irrigationTypeBreakdown: breakdown,
      });
    }

    // sort by date key
    out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    return out;
  }

  buildChartDataPoints(aggregated: AggregatedHistoryRecord[]): ChartDataPoint[] {
    return aggregated.map((a) => ({ label: a.date, grossNeeds: a.totalNeedsGrossMm, effectiveNeeds: a.totalNeedsEffectiveMm, rainfall: a.totalRainfallMm }));
  }

  buildIrrigationTypeBreakdown(records: any[]): IrrigationTypeMetrics[] {
    const map = new Map<string, { total: number; count: number }>();
    for (const it of records) {
      if (Array.isArray(it.data) && it.data.length > 0) {
        for (const item of it.data) {
          const type = item.irrigationId ?? item.irrigationType ?? 'unknown';
          const gross = Number(item.irrigationNeeds ?? item.needs ?? 0);
          const existing = map.get(type) ?? { total: 0, count: 0 };
          existing.total += gross;
          existing.count += 1;
          map.set(type, existing);
        }
      } else {
        const type = it.irrigationType ?? it.irrigationId ?? 'unknown';
        const gross = Number(it.needsGrossMm ?? it.needsGross ?? it.irrigationNeeds ?? 0);
        const existing = map.get(type) ?? { total: 0, count: 0 };
        existing.total += gross;
        existing.count += 1;
        map.set(type, existing);
      }
    }

    const out: IrrigationTypeMetrics[] = [];
    for (const [type, v] of map) out.push({ irrigationType: type, totalNeeds: v.total, count: v.count });
    return out;
  }

  private getIsoWeek(date: Date): number {
    const tmp = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
    // Thursday in current week decides the year.
    tmp.setUTCDate(tmp.getUTCDate() + 4 - (tmp.getUTCDay() || 7));
    const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil(((tmp.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
    return weekNo;
  }

  private getIsoWeekLocal(date: Date): number {
    const tmp = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    tmp.setDate(tmp.getDate() + 4 - (tmp.getDay() || 7));
    const yearStart = new Date(tmp.getFullYear(), 0, 1);
    const weekNo = Math.ceil(((tmp.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
    return weekNo;
  }
}
