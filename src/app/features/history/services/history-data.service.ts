import { Injectable, inject } from '@angular/core';
import { Auth } from '@angular/fire/auth';
import { Firestore, Timestamp, collection, getDocs, orderBy, query, where } from '@angular/fire/firestore';
import { HistoryRawIrrigationItem, HistoryRawRecord } from '../models/aggregated-history.model';

@Injectable({
  providedIn: 'root',
})
export class HistoryDataService {
  private readonly firestore = inject(Firestore);
  private readonly auth = inject(Auth);

  constructor() {}

  async fetchRecordsForPlantations(
    plantationIds: string[],
    start: Date,
    end: Date
  ): Promise<HistoryRawRecord[]> {
    const userId = this.auth.currentUser?.uid;
    if (!userId) {
      throw new Error('User not authenticated');
    }

    if (!plantationIds || plantationIds.length === 0) {
      return [];
    }

    const startTs = Timestamp.fromDate(this.startOfDay(start));
    const endTs = Timestamp.fromDate(this.endOfDay(end));

    const historyCol = collection(this.firestore, 'users', userId, 'history');

    // Firestore limits 'in' to 10 elements - guard accordingly
    const chunkSize = 10;
    const rawResults: Array<Record<string, unknown> & { id: string }> = [];

    for (let i = 0; i < plantationIds.length; i += chunkSize) {
      const chunk = plantationIds.slice(i, i + chunkSize);
      const q = query(
        historyCol,
        where('plantationId', 'in', chunk),
        where('date', '>=', startTs),
        where('date', '<=', endTs),
        orderBy('date', 'asc')
      );

      const snap = await getDocs(q);
      snap.forEach((d) => rawResults.push({ id: d.id, ...d.data() }));
    }

    return rawResults.map((record) => ({
      id: record.id,
      plantationId: String(record['plantationId'] ?? ''),
      date: this.toDateValue(record['date']),
      data: this.toHistoryItems(record['data']),
      createdAt: this.optionalToDateValue(record['createdAt']),
      updatedAt: this.optionalToDateValue(record['updatedAt']),
    }));
  }

  private startOfDay(date: Date): Date {
    const normalized = new Date(date);
    normalized.setHours(0, 0, 0, 0);
    return normalized;
  }

  private endOfDay(date: Date): Date {
    const normalized = new Date(date);
    normalized.setHours(23, 59, 59, 999);
    return normalized;
  }

  private toDateValue(value: unknown): Date {
    const candidate = this.optionalToDateValue(value);
    if (!candidate) {
      throw new Error('Invalid history date');
    }

    return candidate;
  }

  private optionalToDateValue(value: unknown): Date | undefined {
    if (value instanceof Date) {
      return value;
    }

    if (value && typeof value === 'object' && typeof (value as { toDate?: () => Date }).toDate === 'function') {
      const candidate = (value as { toDate: () => Date }).toDate();
      return Number.isNaN(candidate.getTime()) ? undefined : candidate;
    }

    if (typeof value === 'string' || typeof value === 'number') {
      const candidate = new Date(value);
      return Number.isNaN(candidate.getTime()) ? undefined : candidate;
    }

    return undefined;
  }

  private toHistoryItems(value: unknown): HistoryRawIrrigationItem[] {
    if (!Array.isArray(value)) {
      return [];
    }

    return value
      .map((item) => ({
        irrigationId: String((item as { irrigationId?: unknown }).irrigationId ?? ''),
        irrigationNeeds: Number((item as { irrigationNeeds?: unknown }).irrigationNeeds ?? 0),
        effectiveRain: Number((item as { effectiveRain?: unknown }).effectiveRain ?? 0),
      }))
      .filter((item) => item.irrigationId.length > 0);
  }
}
