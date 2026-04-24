import { IrrigationTemporalStorageService } from './irrigation-temporal-storage.service';

describe('IrrigationTemporalStorageService', () => {
  let service: IrrigationTemporalStorageService;

  beforeEach(() => {
    service = new IrrigationTemporalStorageService();
    service.clear('plantation-1');
    service.clear('plantation-2');
    service.clear('plantation-3');
  });

  it('should save and load a valid temporal snapshot by plantationId', () => {
    service.save({
      plantationId: 'plantation-1',
      points: [{ id: 'point-1', lat: -22.1, lon: -45.1, label: 'Ponto 1' }],
      weatherByPoint: [
        {
          id: 'point-1',
          lat: -22.1,
          lon: -45.1,
          status: 'ready',
          weatherData: {
            alerts: [],
            daily: [
              {
                clouds: 1,
                dew_point: 18,
                dt: 1,
                feels_like: { day: 22, eve: 20, morn: 18, night: 17 },
                humidity: 60,
                moon_phase: 0.3,
                moonrise: 1,
                moonset: 2,
                pop: 0.2,
                pressure: 1000,
                Ra: 18,
                rain: 3,
                summary: 'Sol',
                sunrise: 1,
                sunset: 2,
                temp: { day: 23, eve: 21, max: 25, min: 19, morn: 20, night: 19 },
                uvi: 8,
                weather: [{ description: 'limpo', icon: '01d', id: 1, main: 'Clear' }],
                wind_deg: 10,
                wind_gust: 4,
                wind_speed: 2.5,
              },
            ],
          },
        },
      ],
      metadata: {
        extractedAtIso: new Date().toISOString(),
        totalPoints: 1,
        successPoints: 1,
        failedPoints: 0,
      },
    });

    const loaded = service.load('plantation-1');

    expect(loaded).not.toBeNull();
    expect(loaded?.points.length).toBe(1);
    expect(loaded?.weatherByPoint[0]?.status).toBe('ready');
  });

  it('should ignore invalid or corrupted stored schema', () => {
    const key = 'agroflow:temporal-extraction:plantation-2';
    const raw = JSON.stringify({ plantationId: 'plantation-2', points: 'invalid' });

    if (typeof localStorage.setItem === 'function') {
      localStorage.setItem(key, raw);
    } else {
      (service as unknown as { memoryStorage: Map<string, string> }).memoryStorage.set(key, raw);
    }

    const loaded = service.load('plantation-2');

    expect(loaded).toBeNull();
  });

  it('should clear a plantation temporal snapshot', () => {
    service.save({
      plantationId: 'plantation-3',
      points: [],
      weatherByPoint: [],
      metadata: {
        extractedAtIso: new Date().toISOString(),
        totalPoints: 0,
        successPoints: 0,
        failedPoints: 0,
      },
    });

    service.clear('plantation-3');

    expect(service.load('plantation-3')).toBeNull();
  });
});
