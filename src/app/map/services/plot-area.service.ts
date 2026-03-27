import { Injectable } from '@angular/core';
import { GridPoint, MapBoundingBox, MapCoordinate } from '../models/map.models';

const MIN_GRID_STEP_KM = 0.1;
const MAX_GRID_STEP_KM = 20;
const KM_PER_DEGREE_LAT = 110.574;
const KM_PER_DEGREE_LON_AT_EQUATOR = 111.32;

@Injectable({
  providedIn: 'root',
})
export class PlotAreaService {
  isValidPolygon(vertices: MapCoordinate[]): boolean {
    if (vertices.length < 3) {
      return false;
    }

    const area = this.calculatePolygonArea(vertices);
    return area > 0;
  }

  generateGridPoints(
    vertices: MapCoordinate[],
    gridStepKm: number,
    maxPoints = 80
  ): GridPoint[] {
    if (!this.isValidPolygon(vertices) || maxPoints <= 0) {
      return [];
    }

    const normalizedStepKm = this.normalizeGridStepKm(gridStepKm);
    const bbox = this.getBoundingBox(vertices);
    const centroid = this.getCentroid(vertices);
    const stepLat = this.convertKmToLatitudeDegrees(normalizedStepKm);
    const stepLon = this.convertKmToLongitudeDegrees(normalizedStepKm, centroid.lat);
    const points: GridPoint[] = [];

    for (let lat = bbox.minLat; lat <= bbox.maxLat; lat += stepLat) {
      for (let lon = bbox.minLon; lon <= bbox.maxLon; lon += stepLon) {
        const candidate = this.normalizeCoordinate({ lat, lon });

        if (!this.isPointInsidePolygon(candidate, vertices)) {
          continue;
        }

        points.push({
          id: `point-${points.length + 1}`,
          lat: candidate.lat,
          lon: candidate.lon,
        });

        if (points.length >= maxPoints) {
          return points;
        }
      }
    }

    if (points.length > 0) {
      return points;
    }

    const fallbackCentroid = this.getCentroid(vertices);
    if (this.isPointInsidePolygon(fallbackCentroid, vertices)) {
      return [
        {
          id: 'point-1',
          lat: fallbackCentroid.lat,
          lon: fallbackCentroid.lon,
        },
      ];
    }

    return [];
  }

  private normalizeGridStepKm(gridStepKm: number): number {
    if (!Number.isFinite(gridStepKm)) {
      return 1;
    }

    return Math.min(MAX_GRID_STEP_KM, Math.max(MIN_GRID_STEP_KM, gridStepKm));
  }

  private convertKmToLatitudeDegrees(km: number): number {
    return km / KM_PER_DEGREE_LAT;
  }

  private convertKmToLongitudeDegrees(km: number, latitude: number): number {
    const cosLat = Math.cos((latitude * Math.PI) / 180);
    const denominator = Math.max(0.01, KM_PER_DEGREE_LON_AT_EQUATOR * cosLat);
    return km / denominator;
  }

  private getBoundingBox(vertices: MapCoordinate[]): MapBoundingBox {
    const latValues = vertices.map((item) => item.lat);
    const lonValues = vertices.map((item) => item.lon);

    return {
      minLat: Math.min(...latValues),
      maxLat: Math.max(...latValues),
      minLon: Math.min(...lonValues),
      maxLon: Math.max(...lonValues),
    };
  }

  private normalizeCoordinate(point: MapCoordinate): MapCoordinate {
    return {
      lat: Number(point.lat.toFixed(6)),
      lon: Number(point.lon.toFixed(6)),
    };
  }

  private getCentroid(vertices: MapCoordinate[]): MapCoordinate {
    const total = vertices.reduce(
      (accumulator, current) => ({
        lat: accumulator.lat + current.lat,
        lon: accumulator.lon + current.lon,
      }),
      { lat: 0, lon: 0 }
    );

    return {
      lat: Number((total.lat / vertices.length).toFixed(6)),
      lon: Number((total.lon / vertices.length).toFixed(6)),
    };
  }

  private calculatePolygonArea(vertices: MapCoordinate[]): number {
    let area = 0;

    for (let index = 0; index < vertices.length; index += 1) {
      const current = vertices[index];
      const next = vertices[(index + 1) % vertices.length];
      area += current.lon * next.lat - next.lon * current.lat;
    }

    return Math.abs(area / 2);
  }

  private isPointInsidePolygon(point: MapCoordinate, polygon: MapCoordinate[]): boolean {
    let inside = false;

    for (let index = 0, previous = polygon.length - 1; index < polygon.length; previous = index++) {
      const currentVertex = polygon[index];
      const previousVertex = polygon[previous];

      const intersects =
        currentVertex.lat > point.lat !== previousVertex.lat > point.lat &&
        point.lon <
          ((previousVertex.lon - currentVertex.lon) * (point.lat - currentVertex.lat)) /
            (previousVertex.lat - currentVertex.lat) +
            currentVertex.lon;

      if (intersects) {
        inside = !inside;
      }
    }

    return inside;
  }
}
