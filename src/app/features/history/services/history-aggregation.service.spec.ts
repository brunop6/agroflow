import { TestBed } from '@angular/core/testing';
import { HistoryAggregationService } from './history-aggregation.service';
import { Plantation } from '../../plantations/models/plantation.model';
import { PlantationIrrigation } from '../../plantations/models/irrigation.model';
import { HistoryRawRecord } from '../models/aggregated-history.model';

// Datas locais (não UTC): o serviço agrupa por dia no fuso do navegador.
const day = (d: number, h = 8) => new Date(2026, 4, d, h);

const plantation = (id: string, name: string): Plantation => ({
  id,
  name,
  boundaryPoints: [],
  baseKc: 1,
  maxHeight: 1,
  minMoisture: 20,
  maxMoisture: 80,
  createdAt: day(1),
  updatedAt: day(1),
});

const irrigation = (id: string, irrigationType: string, createdAt: Date): PlantationIrrigation =>
  ({ id, irrigationType, coveragePoints: [], flowRate: 100, createdAt, updatedAt: createdAt }) as PlantationIrrigation;

const record = (
  id: string,
  plantationId: string,
  date: Date,
  data: { irrigationId: string; irrigationNeeds: number; effectiveRain: number }[]
): HistoryRawRecord => ({ id, plantationId, date, data });

const range = { start: day(1), end: day(10) };

describe('HistoryAggregationService', () => {
  let service: HistoryAggregationService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(HistoryAggregationService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('buildObjectiveViewState', () => {
    it('consolida por dia: média da necessidade e da chuva, soma da necessidade efetiva', () => {
      const records = [
        record('r1', 'p1', day(1, 8), [{ irrigationId: 'i1', irrigationNeeds: 5, effectiveRain: 1 }]),
        record('r2', 'p1', day(1, 18), [{ irrigationId: 'i1', irrigationNeeds: 7, effectiveRain: 0 }]),
        record('r3', 'p1', day(2), [{ irrigationId: 'i1', irrigationNeeds: 4, effectiveRain: 6 }]),
      ];

      const state = service.buildObjectiveViewState(plantation('p1', 'Lote A'), records, range);
      const [averageGross, averageRain, totalEffective] = state.chart.datasets;

      expect(state.mode).toBe('objective');
      expect(state.chart.labels.length).toBe(2);
      expect(averageGross.data).toEqual([6, 4]);
      expect(averageRain.data).toEqual([0.5, 6]);
      // chuva maior que a necessidade não deixa a necessidade efetiva negativa
      expect(totalEffective.data).toEqual([11, 0]);
      expect(state.summaryCards[2].value).toBe('11 mm');
    });

    it('sem registros não gera dias', () => {
      const state = service.buildObjectiveViewState(plantation('p1', 'Lote A'), [], range);

      expect(state.chart.labels).toEqual([]);
      expect(state.chart.datasets.every((d) => d.data.length === 0)).toBe(true);
    });
  });

  describe('buildDetailedViewState', () => {
    it('numera sistemas do mesmo tipo pela ordem de criação e soma a necessidade efetiva por sistema', () => {
      const irrigations = [
        irrigation('drip-b', 'Gotejamento superficial', day(3)),
        irrigation('drip-a', 'Gotejamento superficial', day(2)),
        irrigation('sprinkler', 'Aspersão fixa', day(4)),
      ];
      const records = [
        record('r1', 'p1', day(5), [
          { irrigationId: 'drip-a', irrigationNeeds: 10, effectiveRain: 2 },
          { irrigationId: 'drip-b', irrigationNeeds: 6, effectiveRain: 1 },
          { irrigationId: 'sprinkler', irrigationNeeds: 3, effectiveRain: 5 },
        ]),
        record('r2', 'p1', day(6), [{ irrigationId: 'drip-a', irrigationNeeds: 4, effectiveRain: 0 }]),
      ];

      const state = service.buildDetailedViewState(plantation('p1', 'Lote A'), irrigations, records, range);
      const pie = Object.fromEntries(state.pie!.labels.map((label, i) => [label, state.pie!.values[i]]));

      expect(state.mode).toBe('detailed');
      expect(pie).toEqual({
        'Gotejamento superficial 1': 12,
        'Gotejamento superficial 2': 5,
        'Aspersão fixa': 0,
      });
      // bruta, chuva e efetiva para cada sistema
      expect(state.chart.datasets.length).toBe(9);
      const dripAEffective = state.chart.datasets.find((d) => d.label === 'Gotejamento superficial 1 - Necessidade efetiva');
      expect(dripAEffective?.data).toEqual([8, 4]);
      expect(state.summaryCards[1].value).toBe('3');
      expect(state.summaryCards[2].value).toBe('17 mm');
    });

    it('usa o id como rótulo quando o sistema não está mais cadastrado', () => {
      const records = [record('r1', 'p1', day(5), [{ irrigationId: 'removido', irrigationNeeds: 2, effectiveRain: 0 }])];

      const state = service.buildDetailedViewState(plantation('p1', 'Lote A'), [], records, range);

      expect(state.pie!.labels).toEqual(['removido']);
    });
  });

  describe('buildOverviewViewState', () => {
    it('soma a necessidade efetiva por lavoura e por dia', () => {
      const plantations = [plantation('p1', 'Lote A'), plantation('p2', 'Lote B')];
      const records = [
        record('r1', 'p1', day(1), [{ irrigationId: 'i1', irrigationNeeds: 10, effectiveRain: 2 }]),
        record('r2', 'p2', day(1), [{ irrigationId: 'i2', irrigationNeeds: 5, effectiveRain: 0 }]),
        record('r3', 'p1', day(2), [{ irrigationId: 'i1', irrigationNeeds: 3, effectiveRain: 0.5 }]),
      ];

      const state = service.buildOverviewViewState(plantations, records, range);
      const dailyTotal = state.chart.datasets.find((d) => d.label === 'Somatório total diário');

      expect(state.mode).toBe('overview');
      expect(state.pie!.labels).toEqual(['Lote A', 'Lote B']);
      expect(state.pie!.values).toEqual([10.5, 5]);
      expect(state.chart.datasets.find((d) => d.label === 'Lote B')?.data).toEqual([5, 0]);
      expect(dailyTotal?.data).toEqual([13, 2.5]);
      expect(state.summaryCards[1].value).toBe('15,5 mm');
      expect(state.summaryCards[2].value).toBe('7,75 mm');
    });
  });
});
