import { TestBed } from '@angular/core/testing';
import { Functions } from '@angular/fire/functions';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { DailyForecast, WeatherInterface } from './weather.interface';
import { WeatherService } from './weather.service';

const EMPTY_WEATHER = { alerts: [], daily: [] } as unknown as WeatherInterface;

describe('WeatherService', () => {
  let service: WeatherService;
  let callGetWeatherData: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [{ provide: Functions, useValue: {} }],
    });

    service = TestBed.inject(WeatherService);
    callGetWeatherData = vi.fn().mockResolvedValue({ data: EMPTY_WEATHER });
    (service as any).callGetWeatherData = callGetWeatherData;
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should call getWeatherData with the expected payload', async () => {
    await new Promise<void>((resolve) =>
      service.getWeatherData(-22.43, -45.45).subscribe(() => resolve())
    );

    expect(callGetWeatherData).toHaveBeenCalledWith({
      lat: -22.43,
      lon: -45.45,
      exclude: 'current,minutely,hourly',
    });
    expect(service.weatherState().status).toBe('ready');
  });

  it('should fetch weather data for multiple points', async () => {
    const results = await new Promise<any[]>((resolve) =>
      service
        .getWeatherDataForPoints([
          { id: 'p1', lat: -22.43, lon: -45.45 },
          { id: 'p2', lat: -22.5, lon: -45.4 },
        ])
        .subscribe(resolve)
    );

    expect(results.length).toBe(2);
    expect(results[0].status).toBe('ready');
    expect(results[1].status).toBe('ready');
    expect(results[0].id).toBe('p1');
    expect(results[1].id).toBe('p2');
    expect(callGetWeatherData).toHaveBeenCalledWith(
      expect.objectContaining({ lat: -22.43, lon: -45.45 })
    );
    expect(callGetWeatherData).toHaveBeenCalledWith(
      expect.objectContaining({ lat: -22.5, lon: -45.4 })
    );
  });

  it('should keep partial results when one point request fails', async () => {
    vi.spyOn(service as any, 'requestWeather').mockImplementation((...args: unknown[]) =>
      args[0] === -22.4 ? throwError(() => new Error('unavailable')) : of(EMPTY_WEATHER)
    );

    const results = await new Promise<any[]>((resolve) =>
      service
        .getWeatherDataForPoints([
          { id: 'ok-point', lat: -22.43, lon: -45.45 },
          { id: 'error-point', lat: -22.4, lon: -45.42 },
        ])
        .subscribe(resolve)
    );

    const okResult = results.find((item) => item.id === 'ok-point');
    const errorResult = results.find((item) => item.id === 'error-point');

    expect(okResult?.status).toBe('ready');
    expect(errorResult?.status).toBe('error');
    expect(errorResult?.weatherData).toBeNull();
  });

  it('should return empty array without issuing requests for empty point list', () => {
    service.getWeatherDataForPoints([]).subscribe((results) => {
      expect(results).toEqual([]);
    });

    expect(callGetWeatherData).not.toHaveBeenCalled();
  });

  it('should extract rain data correctly', () => {
    const dailyForecast = [
      {
        clouds: 55,
        dew_point: 12,
        dt: 1710806400,
        feels_like: { day: 22, eve: 21, morn: 18, night: 17 },
        humidity: 80,
        moon_phase: 0.2,
        moonrise: 1710781200,
        moonset: 1710824400,
        pop: 0.34,
        pressure: 1012,
        Ra: 31.456,
        rain: 5.2,
        summary: 'Cloudy',
        sunrise: 1710820000,
        sunset: 1710863200,
        temp: { day: 24.678, eve: 22, max: 26, min: 18, morn: 19, night: 18 },
        uvi: 6,
        weather: [{ description: 'Nublado', icon: '04d', id: 803, main: 'Clouds' }],
        wind_deg: 180,
        wind_gust: 6,
        wind_speed: 4,
      },
    ] as DailyForecast[];

    const data = service.extractRainData(dailyForecast);

    expect(data.length).toBe(1);
    expect(data[0].probability).toBe('34.00');
    expect(data[0].volume).toBe('5.20');
    expect(data[0].Ra).toBe('31.46');
    expect(data[0].humidity).toBe('80.00');
    expect(data[0].temp).toBe('24.68');
  });

  it('should return 0.00 volume when rain is not provided', () => {
    const dailyForecast = [
      {
        clouds: 10,
        dew_point: 10,
        dt: 1710892800,
        feels_like: { day: 22, eve: 21, morn: 18, night: 17 },
        humidity: 70,
        moon_phase: 0.4,
        moonrise: 1710867600,
        moonset: 1710910800,
        pop: 0.1,
        pressure: 1010,
        Ra: 30,
        summary: 'Sunny',
        sunrise: 1710906400,
        sunset: 1710949600,
        temp: { day: 25, eve: 23, max: 27, min: 18, morn: 19, night: 18 },
        uvi: 7,
        weather: [{ description: 'Ensolarado', icon: '01d', id: 800, main: 'Clear' }],
        wind_deg: 100,
        wind_gust: 5,
        wind_speed: 3,
      },
    ] as DailyForecast[];

    const data = service.extractRainData(dailyForecast);

    expect(data[0].volume).toBe('0.00');
  });

  it('should calculate Ra with positive result', () => {
    const timestamp = new Date('2026-03-19T12:00:00Z').getTime();
    const result = service.calculateRa(-22.4, timestamp);

    expect(result).toBeGreaterThan(0);
  });
});
