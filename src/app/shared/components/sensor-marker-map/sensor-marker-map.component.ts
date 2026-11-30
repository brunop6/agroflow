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
import { MapCoordinate } from '../map/map.models';

@Component({
  selector: 'app-sensor-marker-map',
  standalone: true,
  templateUrl: './sensor-marker-map.component.html',
  styleUrl: './sensor-marker-map.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SensorMarkerMapComponent implements AfterViewInit, OnDestroy {
  readonly coordinate = input<MapCoordinate | null>(null);
  readonly coordinateChanged = output<MapCoordinate>();

  @ViewChild('mapContainer', { static: true })
  private mapContainer!: ElementRef<HTMLDivElement>;

  private map?: L.Map;
  private marker?: L.Marker;

  constructor() {
    effect(() => {
      this.syncMarker(this.coordinate());
    });
  }

  ngAfterViewInit(): void {
    this.map = L.map(this.mapContainer.nativeElement, {
      center: [-15, -47],
      zoom: 4,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(this.map);

    this.map.on('click', (e: L.LeafletMouseEvent) => {
      const coord: MapCoordinate = {
        lat: Number(e.latlng.lat.toFixed(6)),
        lon: Number(e.latlng.lng.toFixed(6)),
      };
      this.placeMarker(coord, false);
      this.coordinateChanged.emit(coord);
    });

    const initial = this.coordinate();
    if (initial) {
      this.placeMarker(initial, true);
    }
  }

  ngOnDestroy(): void {
    this.map?.remove();
  }

  private syncMarker(coord: MapCoordinate | null): void {
    if (!this.map) return;

    if (!coord) {
      this.marker?.remove();
      this.marker = undefined;
      return;
    }

    this.placeMarker(coord, true);
  }

  private placeMarker(coord: MapCoordinate, recenter: boolean): void {
    if (!this.map) return;

    const latlng: L.LatLngExpression = [coord.lat, coord.lon];
    const pinHtml = `<div style="
      width:20px;height:20px;border-radius:50%;
      background:#2a9d8f;border:3px solid #fff;
      box-shadow:0 2px 8px rgba(0,0,0,0.35);
      cursor:grab;
    "></div>`;

    if (this.marker) {
      this.marker.setLatLng(latlng);
    } else {
      const icon = L.divIcon({
        className: '',
        html: pinHtml,
        iconSize: [20, 20],
        iconAnchor: [10, 10],
        popupAnchor: [0, -12],
      });

      this.marker = L.marker(latlng, { draggable: true, icon }).addTo(this.map);

      this.marker.on('dragend', (e) => {
        const pos = (e.target as L.Marker).getLatLng();
        this.coordinateChanged.emit({
          lat: Number(pos.lat.toFixed(6)),
          lon: Number(pos.lng.toFixed(6)),
        });
      });
    }

    if (recenter) {
      const currentZoom = this.map.getZoom();
      this.map.setView(latlng, Math.max(currentZoom, 13));
    }
  }
}
