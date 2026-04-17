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
import * as L from 'leaflet';
import { GridPoint, MapBoundingBox, MapCoordinate } from '../../models/map.models';

@Component({
  selector: 'app-map-selector',
  imports: [CommonModule],
  templateUrl: './map-selector.component.html',
  styleUrl: './map-selector.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MapSelectorComponent implements AfterViewInit, OnDestroy {
  readonly vertices = input<MapCoordinate[]>([]);
  readonly referenceVertices = input<MapCoordinate[]>([]);
  readonly gridPoints = input<GridPoint[]>([]);
  readonly focusBounds = input<MapBoundingBox | null>(null);
  readonly focusCoordinate = input<MapCoordinate | null>(null);

  readonly vertexAdded = output<MapCoordinate>();
  readonly clearRequested = output<void>();

  @ViewChild('mapContainer', { static: true })
  private mapContainer?: ElementRef<HTMLDivElement>;

  private map?: L.Map;
  private readonly referenceLayer = L.featureGroup();
  private readonly polygonLayer = L.featureGroup();
  private readonly vertexLayer = L.featureGroup();
  private readonly gridLayer = L.featureGroup();
  private readonly focusLayer = L.featureGroup();

  constructor() {
    effect(() => {
      this.renderLayers(
        this.referenceVertices(),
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

    this.map = L.map(this.mapContainer.nativeElement, {
      center: [-22.3, -47.1],
      zoom: 6,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(this.map);

    this.referenceLayer.addTo(this.map);
    this.polygonLayer.addTo(this.map);
    this.vertexLayer.addTo(this.map);
    this.gridLayer.addTo(this.map);
    this.focusLayer.addTo(this.map);

    this.map.on('click', (event: L.LeafletMouseEvent) => {
      this.vertexAdded.emit({
        lat: Number(event.latlng.lat.toFixed(6)),
        lon: Number(event.latlng.lng.toFixed(6)),
      });
    });

    this.renderLayers(
      this.referenceVertices(),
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
    vertices: MapCoordinate[],
    gridPoints: GridPoint[],
    focusCoordinate: MapCoordinate | null
  ): void {
    if (!this.map) {
      return;
    }

    this.referenceLayer.clearLayers();
    this.polygonLayer.clearLayers();
    this.vertexLayer.clearLayers();
    this.gridLayer.clearLayers();
    this.focusLayer.clearLayers();

    if (referenceVertices.length >= 3) {
      L.polygon(
        referenceVertices.map((vertex) => [vertex.lat, vertex.lon] as L.LatLngTuple),
        {
          color: 'var(--color-primary)',
          fillColor: 'var(--color-primary)',
          fillOpacity: 0.08,
          weight: 2,
          dashArray: '8 4',
        }
      ).addTo(this.referenceLayer);
    }

    for (const vertex of vertices) {
      L.circleMarker([vertex.lat, vertex.lon], {
        radius: 6,
        color: 'var(--color-secondary)',
        fillColor: 'var(--color-secondary)',
        fillOpacity: 0.85,
        weight: 1,
      }).addTo(this.vertexLayer);
    }

    if (vertices.length >= 3) {
      L.polygon(
        vertices.map((vertex) => [vertex.lat, vertex.lon] as L.LatLngTuple),
        {
          color: 'var(--color-primary)',
          fillColor: 'var(--color-accent-green)',
          fillOpacity: 0.25,
          weight: 2,
        }
      ).addTo(this.polygonLayer);
    }

    for (const point of gridPoints) {
      L.circleMarker([point.lat, point.lon], {
        radius: 4,
        color: 'var(--color-accent-orange)',
        fillColor: 'var(--color-accent-orange)',
        fillOpacity: 0.65,
        weight: 1,
      }).addTo(this.gridLayer);
    }

    if (focusCoordinate) {
      L.circleMarker([focusCoordinate.lat, focusCoordinate.lon], {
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

    if (polygonBounds.isValid()) {
      this.map.fitBounds(polygonBounds.pad(0.2));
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

    const bounds: L.LatLngBoundsExpression = [
      [focusBounds.minLat, focusBounds.minLon],
      [focusBounds.maxLat, focusBounds.maxLon],
    ];

    this.map.fitBounds(bounds, {
      padding: [24, 24],
    });
  }
}
