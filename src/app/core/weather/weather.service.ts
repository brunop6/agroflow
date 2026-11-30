import { Injectable, inject, signal } from '@angular/core';
import { Functions, httpsCallable } from '@angular/fire/functions';
import { Observable, catchError, forkJoin, from, map, of, tap } from 'rxjs';
import {
  DailyForecast,
  ExtractedRainData,
  GetWeatherDataPayload,
  LocationInterface,
  WeatherInterface,
  WeatherPointRequest,
  WeatherPointResult,
  WeatherState,
} from './weather.interface';

const INITIAL_STATE: WeatherState = {
  status: 'empty',
  location: null,
  weatherData: null,
};

@Injectable({
  providedIn: 'root',
})
export class WeatherService {
  private readonly functions = inject(Functions);
  private readonly callGetWeatherData = httpsCallable<GetWeatherDataPayload, WeatherInterface>(
    this.functions,
    'getWeatherData'
  );

  private readonly weatherStateSignal = signal<WeatherState>(INITIAL_STATE);
  readonly weatherState = this.weatherStateSignal.asReadonly();

  setLocation(location: LocationInterface): void {
    this.weatherStateSignal.update((state) => ({
      ...state,
      location,
    }));
  }

  clearWeatherState(): void {
    this.weatherStateSignal.set(INITIAL_STATE);
  }

  /**
   * Obtém os dados do clima para uma localização geográfica
   * @param lat Latitude
   * @param lon Longitude
   * @returns Dados do clima
   * @see https://openweathermap.org/api/one-call-api
   */
  getWeatherData(lat: number, lon: number): Observable<WeatherInterface> {
    return this.requestWeather(lat, lon)
      .pipe(
        tap((weatherData) => {
            if (weatherData && Array.isArray(weatherData.daily)) {
              weatherData.daily.forEach((day) => {
                day.Ra = this.calculateRa(lat, day.dt * 1000);
              });
            }

            this.weatherStateSignal.update((state) => ({
              ...state,
              weatherData,
              status: 'ready',
            }));
          })
      );
  }

  getWeatherDataForPoints(points: WeatherPointRequest[]): Observable<WeatherPointResult[]> {
    if (points.length === 0) {
      return of([]);
    }

    const requests = points.map((point, index) => {
      const pointId = point.id ?? `point-${index + 1}`;

      return this.requestWeather(point.lat, point.lon).pipe(
        map((weatherData) => {
          if (weatherData && Array.isArray(weatherData.daily)) {
            weatherData.daily.forEach((day) => {
              day.Ra = this.calculateRa(point.lat, day.dt * 1000);
            });
          }
          console.log(`Dados do clima para ponto ${pointId}:`, weatherData);
          return {
            id: pointId,
            lat: point.lat,
            lon: point.lon,
            status: 'ready',
            weatherData,
          } as WeatherPointResult;
        }),
        catchError(() =>
          of({
            id: pointId,
            lat: point.lat,
            lon: point.lon,
            status: 'error',
            weatherData: null,
            errorMessage: 'Falha ao consultar previsao para este ponto.',
          } satisfies WeatherPointResult)
        )
      );
    });

    return forkJoin(requests);
  }

  /**
   * Extrai os dados de precipitação diária do clima
   * @param dailyForecast Previsão diária do clima
   * @returns Dados de precipitação
   */
  extractRainData(dailyForecast: DailyForecast[]): ExtractedRainData[] {
    return dailyForecast.map((day) => ({
      date: new Date(day.dt * 1000).toLocaleDateString('pt-BR'),
      probability: (day.pop * 100).toFixed(2),
      volume: (day.rain ?? 0).toFixed(2),
      Ra: day.Ra.toFixed(2),
      humidity: day.humidity.toFixed(2),
      temp: day.temp.day.toFixed(2),
    }));
  }

  /**
   * Calcula a radiação extraterrestre (Ra) em MJ/m²/dia
   * @param latitude Latitude do local em graus
   * @param timestamp Timestamp do dia em milissegundos (Unix time)
   * @returns Ra (MJ/m²/dia)
   * @see https://www.fao.org/4/x0490e/x0490e07.htm#solar%20radiation
   */
  calculateRa(latitude: number, timestamp: number): number {
    const solarConstant = 0.0820;
    const phi = (Math.PI / 180) * latitude;

    const date = new Date(timestamp);
    const startOfYear = new Date(date.getFullYear(), 0, 1);
    const dayOfYear =
      Math.ceil((date.getTime() - startOfYear.getTime()) / (1000 * 60 * 60 * 24)) + 1;

    const dr = 1 + 0.033 * Math.cos((2 * Math.PI / 365) * dayOfYear);
    const delta = 0.409 * Math.sin((2 * Math.PI / 365) * dayOfYear - 1.39);
    const omegaS = Math.acos(-Math.tan(phi) * Math.tan(delta));

    return (
      ((24 * 60) / Math.PI) *
      solarConstant *
      dr *
      (omegaS * Math.sin(phi) * Math.sin(delta) +
        Math.cos(phi) * Math.cos(delta) * Math.sin(omegaS))
    );
  }

  private requestWeather(lat: number, lon: number): Observable<WeatherInterface> {
    return from(this.callGetWeatherData(this.buildWeatherPayload(lat, lon))).pipe(
      map((result) => result.data)
    );
  }

  private buildWeatherPayload(lat: number, lon: number): GetWeatherDataPayload {
    return { lat, lon, exclude: 'current,minutely,hourly' };
  }
}
