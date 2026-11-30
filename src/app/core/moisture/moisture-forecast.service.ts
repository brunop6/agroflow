import { Injectable, inject } from '@angular/core';
import { Functions, httpsCallable } from '@angular/fire/functions';
import { ForecastResult, MoistureForecastPayload } from './moisture-forecast.interface';

/**
 * Previsão de curto prazo da umidade do solo (Cloud Function `moistureForecast`).
 */
@Injectable({ providedIn: 'root' })
export class MoistureForecastService {
  private readonly functions = inject(Functions);
  private readonly callForecast = httpsCallable<MoistureForecastPayload, ForecastResult>(
    this.functions,
    'moistureForecast'
  );

  async getForecast(sensorId: string): Promise<ForecastResult> {
    const res = await this.callForecast({ sensorId });
    return res.data;
  }
}
