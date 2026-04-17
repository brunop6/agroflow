import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { finalize } from 'rxjs';
import { WeatherPointResult, WeatherService } from '../../../../../core/weather';
import { MapSelectorComponent } from '../../../../../shared/components/map/map.component';
import { GridPoint, MapCoordinate } from '../../../../../shared/components/map/map.models';
import { PlotAreaService } from '../../overview/services/plot-area.service';

@Component({
  selector: 'app-irrigation-control-page',
  imports: [CommonModule, MapSelectorComponent],
  templateUrl: './irrigation-control.page.html',
  styleUrl: './irrigation-control.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IrrigationControlPage {
  private readonly plotAreaService = inject(PlotAreaService);
  private readonly weatherService = inject(WeatherService);

  readonly vertices = signal<MapCoordinate[]>([]);
  readonly gridPoints = signal<GridPoint[]>([]);
  readonly weatherByPoint = signal<WeatherPointResult[]>([]);

  readonly gridStepKm = signal(1);
  readonly maxPoints = signal(60);
  readonly isLoading = signal(false);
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
