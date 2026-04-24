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
} from '@angular/core';
import * as leafletMap from 'leaflet';
import { MapCoordinate } from '../../../../../../shared/components/map/map.models';

interface OverviewPoint {
  lat: number;
  lon: number;
  label: string;
}

@Component({
  selector: 'app-overview-map',
  imports: [CommonModule],
  templateUrl: './overview-map.component.html',
  styleUrl: './overview-map.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OverviewMapComponent implements AfterViewInit, OnDestroy {
  readonly plantationBoundary = input<MapCoordinate[]>([]);
  readonly irrigationPolygons = input<MapCoordinate[][]>([]);
  readonly sensorPoints = input<OverviewPoint[]>([]);
  readonly temporalExtractionPoints = input<OverviewPoint[]>([]);

  @ViewChild('mapContainer', { static: true })
  private mapContainer?: ElementRef<HTMLDivElement>;

  private map?: leafletMap.Map;
  private readonly plantationLayer = leafletMap.featureGroup();
  private readonly irrigationLayer = leafletMap.featureGroup();
  private readonly sensorLayer = leafletMap.featureGroup();
  private readonly temporalLayer = leafletMap.featureGroup();

  constructor() {
    effect(() => {
      this.renderLayers(
        this.plantationBoundary(),
        this.irrigationPolygons(),
        this.sensorPoints(),
        this.temporalExtractionPoints()
      );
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
      dragging: true,
      doubleClickZoom: true,
      scrollWheelZoom: true,
      keyboard: true,
    });

    leafletMap
      .tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
      })
      .addTo(this.map);

    this.plantationLayer.addTo(this.map);
    this.irrigationLayer.addTo(this.map);
    this.sensorLayer.addTo(this.map);
    this.temporalLayer.addTo(this.map);

    this.renderLayers(
      this.plantationBoundary(),
      this.irrigationPolygons(),
      this.sensorPoints(),
      this.temporalExtractionPoints()
    );
  }

  ngOnDestroy(): void {
    this.map?.remove();
  }

  private renderLayers(
    plantationBoundary: MapCoordinate[],
    irrigationPolygons: MapCoordinate[][],
    sensorPoints: OverviewPoint[],
    temporalExtractionPoints: OverviewPoint[]
  ): void {
    if (!this.map) {
      return;
    }

    this.plantationLayer.clearLayers();
    this.irrigationLayer.clearLayers();
    this.sensorLayer.clearLayers();
    this.temporalLayer.clearLayers();

    if (plantationBoundary.length >= 3) {
      leafletMap
        .polygon(
          plantationBoundary.map((vertex) => [vertex.lat, vertex.lon] as leafletMap.LatLngTuple),
          {
            color: '#1F7A3D',
            fillColor: '#4CAF50',
            fillOpacity: 0.18,
            weight: 3,
          }
        )
        .addTo(this.plantationLayer)
        .bindTooltip('Area da plantacao');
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
        .addTo(this.irrigationLayer)
        .bindTooltip('Cobertura de irrigacao');
    }

    for (const sensorPoint of sensorPoints) {
      leafletMap
        .circleMarker([sensorPoint.lat, sensorPoint.lon], {
          radius: 6,
          color: '#B91C1C',
          fillColor: '#EF4444',
          fillOpacity: 0.9,
          weight: 1,
        })
        .addTo(this.sensorLayer)
        .bindTooltip(sensorPoint.label);
    }

    for (const temporalPoint of temporalExtractionPoints) {
      leafletMap
        .circleMarker([temporalPoint.lat, temporalPoint.lon], {
          radius: 6,
          color: '#C2410C',
          fillColor: '#F97316',
          fillOpacity: 0.9,
          weight: 1,
        })
        .addTo(this.temporalLayer)
        .bindTooltip(temporalPoint.label);
    }

    const irrigationBounds = this.irrigationLayer.getBounds();
    const plantationBounds = this.plantationLayer.getBounds();

    if (irrigationBounds.isValid()) {
      this.map.fitBounds(irrigationBounds.pad(0.2));
      return;
    }

    if (plantationBounds.isValid()) {
      this.map.fitBounds(plantationBounds.pad(0.2));
    }
  }
}
