import { TestBed } from '@angular/core/testing';
import { IrrigationService } from './irrigation.service';

describe('IrrigationService', () => {
  let service: IrrigationService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    localStorage.clear();
    service = TestBed.inject(IrrigationService);
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('calculateETo', () => {
    it('should calculate ETo correctly using Hargreaves-Samani method', () => {
      const Tmax = 30;
      const Tmin = 20;
      const Tmed = 25;
      const Ra = 20;

      const result = service.calculateETo(Tmax, Tmin, Tmed, Ra);

      expect(result).toBeGreaterThan(0);
      expect(result).toBeCloseTo(2.54, 1); // Expected approximate value
    });

    it('should handle edge case with zero temperature diff', () => {
      const result = service.calculateETo(25, 25, 25, 20);
      expect(result).toBe(0);
    });
  });

  describe('getAverageEfficiency', () => {
    it('should return average efficiency for known irrigation type', () => {
      const result = service.getAverageEfficiency('Gotejamento superficial');
      expect(result).toBe(90); // (85 + 95) / 2
    });

    it('should return 0 for unknown irrigation type', () => {
      const result = service.getAverageEfficiency('Unknown Type');
      expect(result).toBe(0);
    });

    it('should use intense rain range when rain > 10mm for "Chuva"', () => {
      const resultNormalRain = service.getAverageEfficiency('Chuva', 5);
      const resultIntenseRain = service.getAverageEfficiency('Chuva', 15);

      expect(resultNormalRain).toBe(85); // (80 + 90) / 2
      expect(resultIntenseRain).toBe(60); // (50 + 70) / 2
    });
  });

  describe('calculateAdjustedKc', () => {
    it('should calculate adjusted Kc correctly', () => {
      const KcTabulado = 1.0;
      const u2 = 3;
      const URmin = 40;
      const h = 1.5;

      const result = service.calculateAdjustedKc(KcTabulado, u2, URmin, h);

      expect(result).toBeGreaterThan(KcTabulado);
    });
  });

  describe('calculateIrrigationRequirement', () => {
    it('should calculate irrigation requirement correctly', () => {
      const ETo = 5;
      const Kc = 1.0;
      const efficiency = 85;

      const result = service.calculateIrrigationRequirement(ETo, Kc, efficiency);

      expect(result).toBeCloseTo(5.88, 1);
    });
  });

  describe('calculateEffectiveRain', () => {
    it('should calculate effective rain correctly', () => {
      const rain = 20;
      const efficiency = 85;

      const result = service.calculateEffectiveRain(rain, efficiency);

      expect(result).toBe(17);
    });
  });

  describe('Config Management', () => {
    it('should load config from localStorage on init', () => {
      const mockConfig = {
        Ef: 80,
        Efc: [1, 2, 3, 4, 5, 6, 7],
        irrigationType: 'Gotejamento',
        Kc: 1.2,
        maxHeight: 2.0,
        maxMoisture: 30,
        minMoisture: 15,
      };

      localStorage.setItem('irrigationConfig', JSON.stringify(mockConfig));
      // Create a new TestBed and service to load from localStorage
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({});
      const newService = TestBed.inject(IrrigationService);

      expect(newService.irrigationState().config).toEqual(mockConfig);
      expect(newService.irrigationState().status).toBe('ready');
    });

    it('should update config and save to localStorage', () => {
      const newConfig = {
        Ef: 75,
        irrigationType: 'Pivô central',
      };

      service.updateConfig(newConfig);

      const state = service.irrigationState();
      expect(state.config.Ef).toBe(75);
      expect(state.config.irrigationType).toBe('Pivô central');
      expect(state.status).toBe('ready');

      const savedConfig = JSON.parse(localStorage.getItem('irrigationConfig') || '{}');
      expect(savedConfig.Ef).toBe(75);
      expect(savedConfig.irrigationType).toBe('Pivô central');
    });

    it('should clear data and remove from localStorage', () => {
      service.updateConfig({ Ef: 80 });
      service.clearData();

      expect(service.irrigationState().status).toBe('empty');
      expect(localStorage.getItem('irrigationConfig')).toBeNull();
    });
  });
});
