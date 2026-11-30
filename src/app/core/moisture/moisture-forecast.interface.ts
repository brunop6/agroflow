export type MoistureTrend = 'caindo' | 'subindo' | 'estavel' | 'sem_dados';

export interface ForecastResult {
  status: MoistureTrend;
  lastValue: number | null;
  lastAt: string | null;
  sampleCount: number;
  trendPerHour: number | null;
  hoursToThreshold: number | null;
  etaAt: string | null;
  message: string;
  sensorName: string;
  plantationId: string | null;
  model: 'fase1_estatistico' | 'fase2_treinado';
}

export interface MoistureForecastPayload {
  sensorId: string;
}
