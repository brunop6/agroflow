import { TestBed } from '@angular/core/testing';
import { HistoryAggregationService } from './history-aggregation.service';

describe('HistoryAggregationService', () => {
  let service: HistoryAggregationService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(HistoryAggregationService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should group and aggregate daily records', () => {
    const records = [
      { plantationId: 'p1', timestamp: new Date('2026-05-01T08:00:00Z'), needsGrossMm: 5, needsEffectiveMm: 3, rainfallMm: 1, irrigationType: 'drip' },
      { plantationId: 'p1', timestamp: new Date('2026-05-01T18:00:00Z'), needsGrossMm: 7, needsEffectiveMm: 4, rainfallMm: 0, irrigationType: 'drip' },
    ];

    const aggregated = service.aggregateHistoryData(records, { plantationIds: ['p1'], dateRange: { start: '2026-05-01', end: '2026-05-02' }, aggregationLevel: 'daily' });

    expect(aggregated.length).toBe(1);
    expect(aggregated[0].totalNeedsGrossMm).toBe(12);
    expect(aggregated[0].totalNeedsEffectiveMm).toBe(7);
    expect(aggregated[0].totalRainfallMm).toBe(1);
    expect(aggregated[0].irrigationTypeBreakdown.length).toBe(1);
    expect(aggregated[0].irrigationTypeBreakdown[0].irrigationType).toBe('drip');
  });

  it('should group weekly when requested', () => {
    const records = [
      { plantationId: 'p1', timestamp: new Date('2026-05-03T08:00:00Z'), needsGrossMm: 2, irrigationType: 'drip' },
      { plantationId: 'p1', timestamp: new Date('2026-05-05T08:00:00Z'), needsGrossMm: 3, irrigationType: 'sprinkler' },
    ];

    const aggregated = service.aggregateHistoryData(records, { plantationIds: ['p1'], dateRange: { start: '2026-05-01', end: '2026-05-10' }, aggregationLevel: 'weekly' });

    const total = aggregated.reduce((s, a) => s + (a.totalNeedsGrossMm ?? 0), 0);
    expect(total).toBe(5);
  });

  it('buildChartDataPoints returns correct structure', () => {
    const aggregated = [
      { plantationId: 'p1', date: '2026-05-01', aggregationLevel: 'daily', totalNeedsGrossMm: 10, totalNeedsEffectiveMm: 6, totalRainfallMm: 2, irrigationTypeBreakdown: [] },
    ];

    const points = service.buildChartDataPoints(aggregated as any);
    expect(points.length).toBe(1);
    expect(points[0].label).toBe('2026-05-01');
    expect(points[0].grossNeeds).toBe(10);
  });

  it('buildIrrigationTypeBreakdown aggregates by type', () => {
    const records = [
      { plantationId: 'p1', needsGrossMm: 4, irrigationType: 'drip' },
      { plantationId: 'p1', needsGrossMm: 6, irrigationType: 'drip' },
      { plantationId: 'p1', needsGrossMm: 5, irrigationType: 'sprinkler' },
    ];

    const breakdown = service.buildIrrigationTypeBreakdown(records as any);
    const drip = breakdown.find((b) => b.irrigationType === 'drip');
    const sprinkler = breakdown.find((b) => b.irrigationType === 'sprinkler');

    expect(drip).toBeDefined();
    expect(drip?.totalNeeds).toBe(10);
    expect(sprinkler?.totalNeeds).toBe(5);
  });
});
