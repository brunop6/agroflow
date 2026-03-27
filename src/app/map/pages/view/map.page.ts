import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { finalize } from 'rxjs';
import { WeatherPointResult, WeatherService } from '../../../core/weather';
import { MapSelectorComponent } from '../../components/map-selector/map-selector.component';
import {
  GridPoint,
  LocationSearchResult,
  MapBoundingBox,
  MapCoordinate,
} from '../../models/map.models';
import { NominatimService } from '../../services/nominatim.service';
import { PlotAreaService } from '../../services/plot-area.service';

@Component({
  selector: 'app-map.page',
  imports: [CommonModule, MapSelectorComponent],
  templateUrl: './map.page.html',
  styleUrl: './map.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MapPage {
  private readonly plotAreaService = inject(PlotAreaService);
  private readonly weatherService = inject(WeatherService);
  private readonly nominatimService = inject(NominatimService);

  readonly vertices = signal<MapCoordinate[]>([]);
  readonly gridPoints = signal<GridPoint[]>([]);
  readonly weatherByPoint = signal<WeatherPointResult[]>([]);
  readonly locationResults = signal<LocationSearchResult[]>([]);
  readonly selectedLocation = signal<LocationSearchResult | null>(null);
  readonly mapFocusBounds = signal<MapBoundingBox | null>(null);
  readonly locationQuery = signal('');

  readonly gridStepKm = signal(1);
  readonly maxPoints = signal(60);
  readonly isLoading = signal(false);
  readonly isSearchingLocation = signal(false);
  readonly feedbackMessage = signal<string | null>(null);

  readonly isPolygonValid = computed(() => this.plotAreaService.isValidPolygon(this.vertices()));

  readonly weatherSummary = computed(() => {
    const results = this.weatherByPoint();
    const success = results.filter((item) => item.status === 'ready').length;
    const failed = results.filter((item) => item.status === 'error').length;

    return {
      total: results.length,
      success,
      failed,
    };
  });

  onVertexAdded(vertex: MapCoordinate): void {
    this.feedbackMessage.set(null);
    this.vertices.update((items) => [...items, vertex]);
    this.gridPoints.set([]);
    this.weatherByPoint.set([]);
  }

  onClearPolygon(): void {
    this.vertices.set([]);
    this.gridPoints.set([]);
    this.weatherByPoint.set([]);
    this.feedbackMessage.set(null);
  }

  onGridStepKmChanged(event: Event): void {
    const input = event.target as HTMLInputElement;
    const value = Number(input.value);

    if (!Number.isFinite(value) || value <= 0) {
      return;
    }

    this.gridStepKm.set(value);
    this.gridPoints.set([]);
    this.weatherByPoint.set([]);
  }

  onMaxPointsChanged(event: Event): void {
    const input = event.target as HTMLInputElement;
    const value = Number(input.value);

    if (!Number.isInteger(value) || value <= 0) {
      return;
    }

    this.maxPoints.set(value);
    this.gridPoints.set([]);
    this.weatherByPoint.set([]);
  }

  generateGridPoints(): void {
    if (!this.isPolygonValid()) {
      this.feedbackMessage.set('Defina pelo menos 3 vertices para formar uma area valida.');
      this.gridPoints.set([]);
      return;
    }

    const points = this.plotAreaService.generateGridPoints(
      this.vertices(),
      this.gridStepKm(),
      this.maxPoints()
    );

    if (points.length === 0) {
      this.feedbackMessage.set('Nao foi possivel gerar pontos internos para esta area.');
      return;
    }

    this.gridPoints.set(points);
    this.weatherByPoint.set([]);
    this.feedbackMessage.set(
      `${points.length} pontos internos marcados no mapa para pre-visualizacao da consulta.`
    );
  }

  onLocationQueryChanged(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.locationQuery.set(input.value);
  }

  searchLocation(event?: Event): void {
    event?.preventDefault();

    const query = this.locationQuery().trim();
    if (query.length < 2) {
      this.locationResults.set([]);
      this.feedbackMessage.set('Digite ao menos 2 caracteres para buscar uma localidade.');
      return;
    }

    this.isSearchingLocation.set(true);
    this.feedbackMessage.set('Buscando localidade no OpenStreetMap...');

    this.nominatimService
      .searchLocations(query)
      .pipe(finalize(() => this.isSearchingLocation.set(false)))
      .subscribe({
        next: (results) => {
          this.locationResults.set(results);

          if (results.length === 0) {
            this.feedbackMessage.set('Nenhuma localidade encontrada para este termo.');
            return;
          }

          this.feedbackMessage.set(
            `Foram encontrados ${results.length} resultados. Selecione uma localidade para ajustar o zoom.`
          );
        },
        error: () => {
          this.locationResults.set([]);
          this.feedbackMessage.set('Nao foi possivel consultar a localidade agora.');
        },
      });
  }

  selectLocation(result: LocationSearchResult): void {
    this.selectedLocation.set(result);
    this.mapFocusBounds.set(result.boundingBox);
    this.feedbackMessage.set(`Mapa reposicionado para: ${result.displayName}.`);
  }

  fetchWeatherData(): void {
    const points = this.gridPoints();

    if (points.length === 0) {
      this.feedbackMessage.set('Gere a grade de pontos antes de consultar o clima.');
      return;
    }

    this.isLoading.set(true);
    this.feedbackMessage.set('Consultando dados temporais para os pontos da area...');

    this.weatherService
      .getWeatherDataForPoints(points)
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe((results) => {
        this.weatherByPoint.set(results);

        const failed = results.filter((item) => item.status === 'error').length;
        if (failed > 0) {
          this.feedbackMessage.set(
            `Consulta concluida com ${failed} falhas parciais em ${results.length} pontos.`
          );
          return;
        }

        this.feedbackMessage.set(`Consulta concluida para ${results.length} pontos.`);
      });
  }

  firstDayRain(result: WeatherPointResult): string {
    if (result.status !== 'ready' || !result.weatherData || result.weatherData.daily.length === 0) {
      return '-';
    }

    const firstDay = result.weatherData.daily[0];
    return (firstDay.rain ?? 0).toFixed(2);
  }
}
