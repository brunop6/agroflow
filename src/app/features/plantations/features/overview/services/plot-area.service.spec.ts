import { TestBed } from '@angular/core/testing';
import { PlotAreaService } from './plot-area.service';

describe('PlotAreaService', () => {
  let service: PlotAreaService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(PlotAreaService);
  });

  it('should validate polygon with at least 3 points', () => {
    const result = service.isValidPolygon([
      { lat: -22.4, lon: -45.5 },
      { lat: -22.4, lon: -45.4 },
      { lat: -22.3, lon: -45.45 },
    ]);

    expect(result).toBe(true);
  });

  it('should reject polygon with less than 3 points', () => {
    const result = service.isValidPolygon([
      { lat: -22.4, lon: -45.5 },
      { lat: -22.4, lon: -45.4 },
    ]);

    expect(result).toBe(false);
  });

  it('should generate internal grid points limited by max points', () => {
    const points = service.generateGridPoints(
      [
        { lat: -22.45, lon: -45.5 },
        { lat: -22.45, lon: -45.35 },
        { lat: -22.3, lon: -45.35 },
        { lat: -22.3, lon: -45.5 },
      ],
      1,
      12
    );

    expect(points.length).toBeGreaterThan(0);
    expect(points.length).toBeLessThanOrEqual(12);
    expect(points[0]?.id).toBe('point-1');
  });

  it('should return an empty list for invalid polygons', () => {
    const points = service.generateGridPoints(
      [
        { lat: -22.4, lon: -45.5 },
        { lat: -22.4, lon: -45.4 },
      ],
      1,
      10
    );

    expect(points).toEqual([]);
  });

  it('should generate different grid densities for same km step at different latitudes', () => {
    const nearEquator = service.generateGridPoints(
      [
        { lat: 0.0, lon: -45.5 },
        { lat: 0.0, lon: -45.3 },
        { lat: 0.2, lon: -45.3 },
        { lat: 0.2, lon: -45.5 },
      ],
      1,
      5000
    );

    const highLatitude = service.generateGridPoints(
      [
        { lat: -60.0, lon: -45.5 },
        { lat: -60.0, lon: -45.3 },
        { lat: -59.8, lon: -45.3 },
        { lat: -59.8, lon: -45.5 },
      ],
      1,
      5000
    );

    expect(nearEquator.length).toBeGreaterThan(highLatitude.length);
  });
});
