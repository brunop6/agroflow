import { CommonModule } from '@angular/common';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  ViewChild,
  effect,
  input,
  output,
} from '@angular/core';
import * as leafletMap from 'leaflet';
import { GridPoint, MapBoundingBox, MapCoordinate } from './map.models';

@Component({
  selector: 'app-map-selector',
  imports: [CommonModule],
  templateUrl: './map.component.html',
  styleUrl: './map.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MapSelectorComponent implements AfterViewInit, OnDestroy {
  readonly vertices = input<MapCoordinate[]>([]);
  readonly referenceVertices = input<MapCoordinate[]>([]);
  readonly irrigationPolygons = input<MapCoordinate[][]>([]);
  readonly gridPoints = input<GridPoint[]>([]);
  readonly focusBounds = input<MapBoundingBox | null>(null);
  readonly focusCoordinate = input<MapCoordinate | null>(null);

  readonly vertexAdded = output<MapCoordinate>();
  readonly clearRequested = output<void>();

  @ViewChild('mapContainer', { static: true })
  private mapContainer?: ElementRef<HTMLDivElement>;

  private map?: leafletMap.Map;
  private readonly referenceLayer = leafletMap.featureGroup();
  private readonly irrigationLayer = leafletMap.featureGroup();
  private readonly polygonLayer = leafletMap.featureGroup();
  private readonly vertexLayer = leafletMap.featureGroup();
  private readonly gridLayer = leafletMap.featureGroup();
  private readonly focusLayer = leafletMap.featureGroup();

  constructor() {
    effect(() => {
      this.renderLayers(
        this.referenceVertices(),
        this.irrigationPolygons(),
        this.vertices(),
        this.gridPoints(),
        this.focusCoordinate()
      );
    });

    effect(() => {
      this.applyFocusBounds(this.focusBounds());
    });
  }

  ngAfterViewInit(): void {
    if (!this.mapContainer) {
      return;
    }

    this.map = leafletMap.map(this.mapContainer.nativeElement, {
      center: [-22.3, -47.1],
      zoom: 6,
      zoomControl: true,
    });

    leafletMap.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(this.map);

    this.referenceLayer.addTo(this.map);
    this.irrigationLayer.addTo(this.map);
    this.polygonLayer.addTo(this.map);
    this.vertexLayer.addTo(this.map);
    this.gridLayer.addTo(this.map);
    this.focusLayer.addTo(this.map);

    this.map.on('click', (event: leafletMap.LeafletMouseEvent) => {
      this.vertexAdded.emit({
        lat: Number(event.latlng.lat.toFixed(6)),
        lon: Number(event.latlng.lng.toFixed(6)),
      });
    });

    this.renderLayers(
      this.referenceVertices(),
      this.irrigationPolygons(),
      this.vertices(),
      this.gridPoints(),
      this.focusCoordinate()
    );
    this.applyFocusBounds(this.focusBounds());
  }

  ngOnDestroy(): void {
    this.map?.remove();
  }

  onClearSelection(): void {
    this.clearRequested.emit();
  }

  private renderLayers(
    referenceVertices: MapCoordinate[],
    irrigationPolygons: MapCoordinate[][],
    vertices: MapCoordinate[],
    gridPoints: GridPoint[],
    focusCoordinate: MapCoordinate | null
  ): void {
    if (!this.map) {
      return;
    }

    this.referenceLayer.clearLayers();
    this.irrigationLayer.clearLayers();
    this.polygonLayer.clearLayers();
    this.vertexLayer.clearLayers();
    this.gridLayer.clearLayers();
    this.focusLayer.clearLayers();

    if (referenceVertices.length >= 3) {
      leafletMap.polygon(
        referenceVertices.map((vertex) => [vertex.lat, vertex.lon] as leafletMap.LatLngTuple),
        {
          color: 'var(--color-primary)',
          fillColor: 'var(--color-primary)',
          fillOpacity: 0.08,
          weight: 2,
          dashArray: '8 4',
        }
      ).addTo(this.referenceLayer);
    }

    for (const irrigationPolygon of irrigationPolygons) {
      if (irrigationPolygon.length < 3) {
        continue;
      }

      leafletMap
        .polygon(
          irrigationPolygon.map((vertex) => [vertex.lat, vertex.lon] as leafletMap.LatLngTuple),
          {
            color: '#1D4ED8',
            fillColor: '#3B82F6',
            fillOpacity: 0.2,
            weight: 2,
          }
        )
        .addTo(this.irrigationLayer);
    }

    for (const vertex of vertices) {
      leafletMap.circleMarker([vertex.lat, vertex.lon], {
        radius: 6,
        color: 'var(--color-secondary)',
        fillColor: 'var(--color-secondary)',
        fillOpacity: 0.85,
        weight: 1,
      }).addTo(this.vertexLayer);
    }

    if (vertices.length >= 3) {
      leafletMap.polygon(
        vertices.map((vertex) => [vertex.lat, vertex.lon] as leafletMap.LatLngTuple),
        {
          color: 'var(--color-primary)',
          fillColor: 'var(--color-accent-green)',
          fillOpacity: 0.25,
          weight: 2,
        }
      ).addTo(this.polygonLayer);
    }

    for (const point of gridPoints) {
      leafletMap.circleMarker([point.lat, point.lon], {
        radius: 4,
        color: 'var(--color-accent-orange)',
        fillColor: 'var(--color-accent-orange)',
        fillOpacity: 0.65,
        weight: 1,
      }).addTo(this.gridLayer);
    }

    if (focusCoordinate) {
      leafletMap.circleMarker([focusCoordinate.lat, focusCoordinate.lon], {
        radius: 8,
        color: 'var(--color-primary)',
        fillColor: 'var(--color-primary)',
        fillOpacity: 0.5,
        weight: 2,
      }).addTo(this.focusLayer);
    }

    const polygonBounds = this.polygonLayer.getBounds();
    const referenceBounds = this.referenceLayer.getBounds();
    const gridBounds = this.gridLayer.getBounds();
    const irrigationBounds = this.irrigationLayer.getBounds();

    if (polygonBounds.isValid()) {
      this.map.fitBounds(polygonBounds.pad(0.2));
      return;
    }

    if (irrigationBounds.isValid()) {
      this.map.fitBounds(irrigationBounds.pad(0.2));
      return;
    }

    if (referenceBounds.isValid()) {
      this.map.fitBounds(referenceBounds.pad(0.2));
      return;
    }

    if (gridBounds.isValid()) {
      this.map.fitBounds(gridBounds.pad(0.2));
    }
  }

  private applyFocusBounds(focusBounds: MapBoundingBox | null): void {
    if (!this.map || !focusBounds) {
      return;
    }

    if (this.vertices().length > 0 || this.gridPoints().length > 0) {
      return;
    }

    const bounds: leafletMap.LatLngBoundsExpression = [
      [focusBounds.minLat, focusBounds.minLon],
      [focusBounds.maxLat, focusBounds.maxLon],
    ];

    this.map.fitBounds(bounds, {
      padding: [24, 24],
    });
  }
}
