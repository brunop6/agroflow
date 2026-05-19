import { WeatherPointResult } from '../../../../../core/weather';
import { GridPoint } from '../../../../../shared/components/map/map.models';

export interface TemporalExtractionPoint extends GridPoint {
  label: string;
}

export interface TemporalExtractionMetadata {
  extractedAtIso: string;
  totalPoints: number;
  successPoints: number;
  failedPoints: number;
}

export interface TemporalExtractionSnapshot {
  plantationId: string;
  points: TemporalExtractionPoint[];
  weatherByPoint: WeatherPointResult[];
  metadata: TemporalExtractionMetadata;
}
