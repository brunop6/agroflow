import { Injectable } from '@angular/core';
import { WeatherPointResult } from '../../../../../core/weather';
import {
  TemporalExtractionMetadata,
  TemporalExtractionPoint,
  TemporalExtractionSnapshot,
} from '../models/temporal-extraction.model';

@Injectable({
  providedIn: 'root',
})
export class IrrigationTemporalStorageService {
  private readonly keyPrefix = 'agroflow:temporal-extraction';
  private readonly memoryStorage = new Map<string, string>();

  save(snapshot: TemporalExtractionSnapshot): void {
    const normalized = this.normalizeSnapshot(snapshot);
    if (!normalized) {
      return;
    }

    const key = this.getStorageKey(snapshot.plantationId);
    const value = JSON.stringify(normalized);

    if (this.canUseStorageMethod('setItem')) {
      localStorage.setItem(key, value);
      return;
    }

    this.memoryStorage.set(key, value);
  }

  load(plantationId: string): TemporalExtractionSnapshot | null {
    const key = this.getStorageKey(plantationId);
    const raw = this.canUseStorageMethod('getItem')
      ? localStorage.getItem(key)
      : this.memoryStorage.get(key) ?? null;

    if (!raw) {
      return null;
    }

    try {
      const parsed: unknown = JSON.parse(raw);
      const normalized = this.normalizeSnapshot(parsed);
      return normalized?.plantationId === plantationId ? normalized : null;
    } catch {
      return null;
    }
  }

  clear(plantationId: string): void {
    const key = this.getStorageKey(plantationId);

    if (this.canUseStorageMethod('removeItem')) {
      localStorage.removeItem(key);
    }

    this.memoryStorage.delete(key);
  }

  private getStorageKey(plantationId: string): string {
    return `${this.keyPrefix}:${plantationId}`;
  }

  private normalizeSnapshot(value: unknown): TemporalExtractionSnapshot | null {
    if (!value || typeof value !== 'object') {
      return null;
    }

    const source = value as Partial<TemporalExtractionSnapshot>;
    if (typeof source.plantationId !== 'string' || source.plantationId.trim().length === 0) {
      return null;
    }

    const normalizedPoints = this.normalizePoints(source.points);
    const normalizedWeather = this.normalizeWeatherResults(source.weatherByPoint);
    if (!normalizedPoints || !normalizedWeather) {
      return null;
    }

    const normalizedMetadata = this.normalizeMetadata(source.metadata, normalizedWeather.length);
    if (!normalizedMetadata) {
      return null;
    }

    return {
      plantationId: source.plantationId,
      points: normalizedPoints,
      weatherByPoint: normalizedWeather,
      metadata: normalizedMetadata,
    };
  }

  private normalizePoints(points: unknown): TemporalExtractionPoint[] | null {
    if (!Array.isArray(points)) {
      return null;
    }

    const normalized: TemporalExtractionPoint[] = [];
    for (const item of points) {
      if (!item || typeof item !== 'object') {
        return null;
      }

      const candidate = item as Partial<TemporalExtractionPoint>;
      if (
        typeof candidate.id !== 'string' ||
        typeof candidate.label !== 'string' ||
        !this.isFiniteNumber(candidate.lat) ||
        !this.isFiniteNumber(candidate.lon)
      ) {
        return null;
      }

      normalized.push({
        id: candidate.id,
        label: candidate.label,
        lat: candidate.lat,
        lon: candidate.lon,
      });
    }

    return normalized;
  }

  private normalizeWeatherResults(results: unknown): WeatherPointResult[] | null {
    if (!Array.isArray(results)) {
      return null;
    }

    const normalized: WeatherPointResult[] = [];

    for (const item of results) {
      if (!item || typeof item !== 'object') {
        return null;
      }

      const result = item as Partial<WeatherPointResult>;
      const status = result.status;
      const hasValidStatus = status === 'ready' || status === 'error';

      if (
        typeof result.id !== 'string' ||
        !this.isFiniteNumber(result.lat) ||
        !this.isFiniteNumber(result.lon) ||
        !hasValidStatus
      ) {
        return null;
      }

      if (result.status === 'ready' && !result.weatherData) {
        return null;
      }

      normalized.push({
        id: result.id,
        lat: result.lat,
        lon: result.lon,
        status,
        weatherData: result.weatherData ?? null,
        errorMessage: typeof result.errorMessage === 'string' ? result.errorMessage : undefined,
      });
    }

    return normalized;
  }

  private normalizeMetadata(
    metadata: unknown,
    totalFromWeatherResults: number
  ): TemporalExtractionMetadata | null {
    if (!metadata || typeof metadata !== 'object') {
      return null;
    }

    const source = metadata as Partial<TemporalExtractionMetadata>;

    if (
      typeof source.extractedAtIso !== 'string' ||
      !Number.isFinite(Date.parse(source.extractedAtIso)) ||
      !this.isFiniteNumber(source.totalPoints) ||
      !this.isFiniteNumber(source.successPoints) ||
      !this.isFiniteNumber(source.failedPoints)
    ) {
      return null;
    }

    const totalPoints = Math.trunc(source.totalPoints);
    const successPoints = Math.trunc(source.successPoints);
    const failedPoints = Math.trunc(source.failedPoints);

    if (totalPoints < 0 || successPoints < 0 || failedPoints < 0) {
      return null;
    }

    if (successPoints + failedPoints !== totalPoints) {
      return null;
    }

    if (totalPoints !== totalFromWeatherResults) {
      return null;
    }

    return {
      extractedAtIso: source.extractedAtIso,
      totalPoints,
      successPoints,
      failedPoints,
    };
  }

  private isFiniteNumber(value: unknown): value is number {
    return typeof value === 'number' && Number.isFinite(value);
  }

  private canUseStorageMethod(method: 'setItem' | 'getItem' | 'removeItem'): boolean {
    return typeof localStorage !== 'undefined' && typeof localStorage[method] === 'function';
  }
}
