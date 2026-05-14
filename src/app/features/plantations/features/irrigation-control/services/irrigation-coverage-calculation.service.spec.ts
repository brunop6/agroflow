import { TestBed } from '@angular/core/testing';
import { IrrigationCoverageCalculationService } from './irrigation-coverage-calculation.service';
import { IrrigationCalculationResult, PlantationIrrigation } from '../../../models/irrigation.model';

describe('IrrigationCoverageCalculationService', () => {
  let service: IrrigationCoverageCalculationService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(IrrigationCoverageCalculationService);
  });

  it('should map points by irrigation coverage and flag missing coverage', () => {
    const irrigations = [
      {
        id: 'ir-1',
        irrigationType: 'Gotejamento superficial',
        coveragePoints: [
          { lat: 0, lon: 0 },
          { lat: 0, lon: 1 },
          { lat: 1, lon: 1 },
        ],
        flowRate: 10,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: 'ir-2',
        irrigationType: 'Aspersão fixa',
        coveragePoints: [
          { lat: 2, lon: 2 },
          { lat: 2, lon: 3 },
          { lat: 3, lon: 3 },
        ],
        flowRate: 12,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ] as PlantationIrrigation[];

    const mapping = service.buildCoverageMapping(
      irrigations,
      [{ id: 'p-1', lat: 0.5, lon: 0.5 }],
      (point, polygon) => polygon[0]?.lat === 0 && point.lat < 1
    );

    expect(mapping[0]?.pointIds.length).toBe(1);
    expect(mapping[1]?.pointIds.length).toBe(0);
  });

  it('should enable calculate CTA only when all prerequisites are satisfied', () => {
    const enabled = service.canEnableCalculation({
      weatherTotal: 2,
      weatherFailures: 0,
      hasValidAgronomicParams: true,
      hasIrrigationSystems: true,
      isCoverageValid: true,
      isExtractingWeather: false,
      isSavingHistory: false,
      isContextLoading: false,
    });

    const disabled = service.canEnableCalculation({
      weatherTotal: 2,
      weatherFailures: 1,
      hasValidAgronomicParams: true,
      hasIrrigationSystems: true,
      isCoverageValid: true,
      isExtractingWeather: false,
      isSavingHistory: false,
      isContextLoading: false,
    });

    expect(enabled).toBe(true);
    expect(disabled).toBe(false);
  });

  it('should aggregate first-day weather averages from multiple points', () => {
    const aggregated = service.averageFirstDayByPoints(
      [
        {
          id: 'p1',
          lat: 0,
          lon: 0,
          status: 'ready',
          errorMessage: undefined,
          weatherData: {
            alerts: [],
            daily: [
              {
                clouds: 0,
                dew_point: 0,
                dt: 1,
                feels_like: { day: 0, eve: 0, morn: 0, night: 0 },
                humidity: 50,
                moon_phase: 0,
                moonrise: 0,
                moonset: 0,
                pop: 0,
                pressure: 0,
                Ra: 20,
                rain: 4,
                summary: '',
                sunrise: 0,
                sunset: 0,
                temp: { day: 22, eve: 0, max: 26, min: 18, morn: 0, night: 0 },
                uvi: 0,
                weather: [],
                wind_deg: 0,
                wind_gust: 0,
                wind_speed: 2,
              },
            ],
          },
        },
        {
          id: 'p2',
          lat: 0,
          lon: 0,
          status: 'ready',
          errorMessage: undefined,
          weatherData: {
            alerts: [],
            daily: [
              {
                clouds: 0,
                dew_point: 0,
                dt: 1,
                feels_like: { day: 0, eve: 0, morn: 0, night: 0 },
                humidity: 70,
                moon_phase: 0,
                moonrise: 0,
                moonset: 0,
                pop: 0,
                pressure: 0,
                Ra: 10,
                rain: 2,
                summary: '',
                sunrise: 0,
                sunset: 0,
                temp: { day: 20, eve: 0, max: 24, min: 16, morn: 0, night: 0 },
                uvi: 0,
                weather: [],
                wind_deg: 0,
                wind_gust: 0,
                wind_speed: 4,
              },
            ],
          },
        },
      ],
      { windSpeed: 2, humidity: 45 }
    );

    expect(aggregated.averageRainMm).toBe(3);
    expect(aggregated.averageRa).toBe(15);
    expect(aggregated.averageTMed).toBe(21);
    expect(aggregated.averageWindSpeed).toBe(3);
  });

  it('should convert irrigation depth in mm to liters by area', () => {
    expect(service.calculateLiters(5, 200)).toBe(1000);
  });

  it('should create history payload from irrigation results', () => {
    const results: IrrigationCalculationResult[] = [
      {
        irrigationId: 'ir-1',
        irrigationType: 'Gotejamento superficial',
        flowRate: 10,
        coveredAreaM2: 100,
        averageRainMm: 2,
        effectiveRainMm: 1.5,
        irrigationNeedsMm: 3,
        irrigationNeedsLiters: 300,
        irrigationActiveMinutes: 30,
        eto: 4,
        adjustedKc: 1,
      },
    ];

    const payload = service.toHistoryItems(results);

    expect(payload).toEqual([
      {
        irrigationId: 'ir-1',
        irrigationNeeds: 3,
        effectiveRain: 1.5,
      },
    ]);
  });
});
