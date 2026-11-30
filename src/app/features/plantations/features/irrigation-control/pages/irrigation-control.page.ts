import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { EMPTY, finalize, forkJoin } from 'rxjs';
import { distinctUntilChanged, map, switchMap } from 'rxjs/operators';
import { IrrigationService } from '../../../../../core/irrigation/irrigation-needs.service';
import { WeatherPointResult, WeatherService } from '../../../../../core/weather';
import { MapSelectorComponent } from '../../../../../shared/components/map/map.component';
import { GridPoint, MapCoordinate } from '../../../../../shared/components/map/map.models';
import { Plantation } from '../../../models/plantation.model';
import {
  IrrigationCalculationResult,
  IrrigationCoveragePointMapping,
  PlantationIrrigation,
  PlantationIrrigationTotals,
} from '../../../models/irrigation.model';
import { PlantationService } from '../../../services/plantation.service';
import { corLavoura } from '../../../../../core/ui/paginas';
import { NotificationsService } from '../../../../../core/notifications/notifications.service';
import { ToastService } from '../../../../../core/ui/toast.service';
import { PlotAreaService } from '../../overview/services/plot-area.service';
import { PlantationIrrigationService } from '../../irrigations/services/plantation-irrigation.service';
import { IrrigationTemporalStorageService } from '../services/irrigation-temporal-storage.service';
import { IrrigationCoverageCalculationService } from '../services/irrigation-coverage-calculation.service';
import {
  TemporalExtractionPoint,
  TemporalExtractionSnapshot,
} from '../models/temporal-extraction.model';
import { PlantationHistoryService } from '../../history/services/plantation-history.service';
import { AreaUnitPipe } from '../pipes/area-unit.pipe';
import { VolumeUnitPipe } from '../pipes/volume-unit.pipe';

const DEFAULT_WIND_SPEED = 2;
const DEFAULT_MIN_HUMIDITY = 45;

interface UnitInfoModalContent {
  title: string;
  description: string;
}

@Component({
  selector: 'app-irrigation-control-page',
  imports: [CommonModule, RouterLink, MapSelectorComponent],
  templateUrl: './irrigation-control.page.html',
  styleUrl: './irrigation-control.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IrrigationControlPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly plantationService = inject(PlantationService);
  /** lavouras para trocar de lavoura sem sair da tela */
  readonly plantations = this.plantationService.plantations;
  readonly cor = corLavoura;
  private readonly notifications = inject(NotificationsService);
  private readonly toast = inject(ToastService);
  private readonly plantationIrrigationService = inject(PlantationIrrigationService);
  private readonly plotAreaService = inject(PlotAreaService);
  private readonly irrigationService = inject(IrrigationService);
  private readonly weatherService = inject(WeatherService);
  private readonly temporalStorageService = inject(IrrigationTemporalStorageService);
  private readonly irrigationCoverageCalculationService = inject(IrrigationCoverageCalculationService);
  private readonly historyService = inject(PlantationHistoryService);
  private readonly areaUnitPipe = new AreaUnitPipe();
  private readonly volumeUnitPipe = new VolumeUnitPipe();

  readonly plantationId = signal<string | null>(null);
  readonly plantation = signal<Plantation | null>(null);
  readonly irrigations = signal<PlantationIrrigation[]>([]);
  readonly isContextLoading = signal(false);
  readonly contextErrorMessage = signal<string | null>(null);

  readonly vertices = signal<MapCoordinate[]>([]);
  readonly gridPoints = signal<GridPoint[]>([]);
  readonly weatherByPoint = signal<WeatherPointResult[]>([]);
  readonly calculationResults = signal<IrrigationCalculationResult[]>([]);

  readonly gridStepKm = signal(1);
  readonly maxPoints = signal(60);
  readonly isLoading = signal(false);
  readonly isSavingHistory = signal(false);
  readonly feedbackMessage = signal<string | null>(null);
  readonly unitInfoModal = signal<UnitInfoModalContent | null>(null);

  readonly isPolygonValid = computed(() => this.plotAreaService.isValidPolygon(this.vertices()));
  readonly hasIrrigationSystems = computed(() => this.irrigations().length > 0);

  readonly hasValidAgronomicParams = computed(() => {
    const plantation = this.plantation();
    if (!plantation) {
      return false;
    }

    return (
      plantation.baseKc > 0 &&
      plantation.maxHeight > 0 &&
      plantation.minMoisture >= 0 &&
      plantation.maxMoisture <= 100 &&
      plantation.maxMoisture >= plantation.minMoisture
    );
  });

  readonly coverageByIrrigation = computed<IrrigationCoveragePointMapping[]>(() => {
    return this.irrigationCoverageCalculationService.buildCoverageMapping(
      this.irrigations(),
      this.gridPoints(),
      (point, polygon) => this.plotAreaService.containsPoint(point, polygon)
    );
  });

  readonly isCoverageValid = computed(
    () =>
      this.coverageByIrrigation().length > 0 &&
      this.coverageByIrrigation().every((mapping) => mapping.pointIds.length > 0)
  );

  readonly irrigationPolygons = computed<MapCoordinate[][]>(() =>
    this.irrigations().map((irrigation) =>
      irrigation.coveragePoints.map((point) => ({ lat: point.lat, lon: point.lon }))
    )
  );

  readonly systemsWithoutCoverage = computed(() =>
    this.coverageByIrrigation().filter((mapping) => mapping.pointIds.length === 0)
  );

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

  readonly canCalculate = computed(() => {
    const summary = this.weatherSummary();

    return this.irrigationCoverageCalculationService.canEnableCalculation({
      weatherTotal: summary.total,
      weatherFailures: summary.failed,
      hasValidAgronomicParams: this.hasValidAgronomicParams(),
      hasIrrigationSystems: this.hasIrrigationSystems(),
      isCoverageValid: this.isCoverageValid(),
      isExtractingWeather: this.isLoading(),
      isSavingHistory: this.isSavingHistory(),
      isContextLoading: this.isContextLoading(),
    });
  });

  readonly calculationTotals = computed<PlantationIrrigationTotals>(() => {
    const results = this.calculationResults();

    return {
      totalCoveredAreaM2: this.roundToTwo(results.reduce((sum, item) => sum + item.coveredAreaM2, 0)),
      totalIrrigationNeedsMm: this.roundToTwo(
        results.reduce((sum, item) => sum + item.irrigationNeedsMm, 0)
      ),
      totalIrrigationNeedsLiters: this.roundToTwo(
        results.reduce((sum, item) => sum + item.irrigationNeedsLiters, 0)
      ),
    };
  });

  ngOnInit(): void {
    this.route.paramMap
      .pipe(
        map((params) => params.get('plantationId')),
        distinctUntilChanged(),
        switchMap((plantationId) => {
          if (!plantationId) {
            this.resetContextState();
            this.contextErrorMessage.set('Plantação nao informada na rota.');
            return EMPTY;
          }

          this.plantationId.set(plantationId);
          this.plantation.set(null);
          this.irrigations.set([]);
          this.contextErrorMessage.set(null);
          this.isContextLoading.set(true);
          this.clearCalculationState();

          return forkJoin({
            plantation: this.plantationService.getPlantationById(plantationId),
            irrigations: this.plantationIrrigationService.loadPlantationIrrigations(plantationId),
          });
        })
      )
      .subscribe({
        next: (result) => {
          if (!result) {
            this.isContextLoading.set(false);
            return;
          }

          if (!result.plantation) {
            this.contextErrorMessage.set('Plantação nao encontrada.');
            this.isContextLoading.set(false);
            return;
          }

          this.plantation.set(result.plantation);
          this.irrigations.set(result.irrigations);
          this.vertices.set(result.plantation.boundaryPoints);
          this.restoreTemporalData(result.plantation.id);
          this.isContextLoading.set(false);
        },
        error: (error: unknown) => {
          console.error('Erro ao carregar contexto do controle de irrigação:', error);
          this.contextErrorMessage.set('Nao foi possivel carregar os dados da plantação.');
          this.isContextLoading.set(false);
        },
      });
  }

  onVertexAdded(vertex: MapCoordinate): void {
    this.feedbackMessage.set(null);
    this.vertices.update((items) => [...items, vertex]);
    this.gridPoints.set([]);
    this.weatherByPoint.set([]);
    this.calculationResults.set([]);
  }

  onClearPolygon(): void {
    this.vertices.set([]);
    this.gridPoints.set([]);
    this.weatherByPoint.set([]);
    this.calculationResults.set([]);
    this.feedbackMessage.set(null);

    const plantationId = this.plantationId();
    if (plantationId) {
      this.temporalStorageService.clear(plantationId);
    }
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
    this.calculationResults.set([]);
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
    this.calculationResults.set([]);
  }

  generateGridPoints(): void {
    if (!this.isPolygonValid()) {
      this.feedbackMessage.set('Defina pelo menos 3 vertices para formar uma area valida.');
      this.gridPoints.set([]);
      return;
    }

    if (!this.hasIrrigationSystems()) {
      this.feedbackMessage.set('Cadastre pelo menos um sistema de irrigação antes de gerar pontos.');
      this.gridPoints.set([]);
      return;
    }

    const isInsideAnyIrrigation = (p: GridPoint) =>
      this.irrigations().some((irrigation) =>
        this.plotAreaService.containsPoint({ lat: p.lat, lon: p.lon }, irrigation.coveragePoints)
      );

    // Gera com limite maior para varrer toda a área e encontrar um ponto dentro de um sistema
    let points = this.plotAreaService.generateGridPoints(
      this.vertices(),
      this.gridStepKm(),
      200 // Limite máximo para varrer bem a área
    );

    if (points.length === 0) {
      this.feedbackMessage.set('Nao foi possivel gerar pontos internos para esta area.');
      return;
    }

    // Encontra o primeiro ponto dentro de um sistema de irrigação
    const foundIndex = points.findIndex(isInsideAnyIrrigation);
    if (foundIndex >= 0) {
      // Reordena a partir do ponto encontrado
      const reordered = [...points.slice(foundIndex), ...points.slice(0, foundIndex)];
      reordered.forEach((pt, i) => (pt.id = `point-${i + 1}`));
      
      // Retorna apenas até maxPoints, começando do que está dentro do sistema
      const limited = reordered.slice(0, this.maxPoints());
      this.gridPoints.set(limited);
      this.weatherByPoint.set([]);
      this.calculationResults.set([]);
      this.feedbackMessage.set(
        `${limited.length} pontos internos marcados no mapa para pre-visualização da consulta.`
      );
      return;
    }

    // Nenhum ponto está dentro de um sistema de irrigação
    this.gridPoints.set(points.slice(0, this.maxPoints()));
    this.weatherByPoint.set([]);
    this.calculationResults.set([]);
    this.feedbackMessage.set(
      `${points.length} pontos gerados, mas nenhum esta dentro dos limites dos sistemas de irrigação cadastrados.`
    );
  }

  fetchWeatherData(): void {
    if (!this.hasValidAgronomicParams()) {
      this.feedbackMessage.set(
        'Parametros agronomicos da plantação estao incompletos. Revise antes da extração.'
      );
      return;
    }

    if (!this.hasIrrigationSystems()) {
      this.feedbackMessage.set('Cadastre pelo menos um sistema de irrigação antes da extração.');
      return;
    }

    const points = this.gridPoints();

    if (points.length === 0) {
      this.feedbackMessage.set('Gere a grade de pontos antes de consultar o clima.');
      return;
    }

    if (!this.isCoverageValid()) {
      const missing = this.systemsWithoutCoverage()
        .map((item) => item.irrigationType)
        .join(', ');

      this.feedbackMessage.set(
        `Extração bloqueada. Sistemas sem ponto interno: ${missing}. Ajuste a grade.`
      );
      return;
    }

    this.isLoading.set(true);
    this.feedbackMessage.set('Consultando dados temporais para os pontos da area...');

    this.weatherService
      .getWeatherDataForPoints(points)
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe((results) => {
        this.weatherByPoint.set(results);
        this.calculationResults.set([]);
        this.persistTemporalSnapshot(points, results);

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

  calculateIrrigationByCoverage(): void {
    if (!this.canCalculate()) {
      this.feedbackMessage.set(
        'Nao foi possivel calcular. Verifique extração, cobertura por sistema e parametros da plantação.'
      );
      return;
    }

    const plantation = this.plantation();
    if (!plantation) {
      return;
    }

    const readyByPointId = new Map(
      this.weatherByPoint()
        .filter((result): result is WeatherPointResult & { status: 'ready' } => result.status === 'ready')
        .map((result) => [result.id, result])
    );

    const results: IrrigationCalculationResult[] = [];

    for (const irrigation of this.irrigations()) {
      const pointIds =
        this.coverageByIrrigation().find((mapping) => mapping.irrigationId === irrigation.id)?.pointIds ?? [];

      const matchingResults = pointIds
        .map((pointId) => readyByPointId.get(pointId))
        .filter((item): item is WeatherPointResult & { status: 'ready' } => !!item);

      if (matchingResults.length === 0) {
        continue;
      }

      const aggregated = this.irrigationCoverageCalculationService.averageFirstDayByPoints(
        matchingResults,
        {
          windSpeed: DEFAULT_WIND_SPEED,
          humidity: DEFAULT_MIN_HUMIDITY,
        }
      );
      const efficiency = this.irrigationService.getAverageEfficiency(
        irrigation.irrigationType,
        aggregated.averageRainMm
      );

      const eto = this.irrigationService.calculateETo(
        aggregated.averageTMax,
        aggregated.averageTMin,
        aggregated.averageTMed,
        aggregated.averageRa
      );

      const adjustedKc = this.irrigationService.calculateAdjustedKc(
        plantation.baseKc,
        aggregated.averageWindSpeed,
        aggregated.averageHumidity,
        plantation.maxHeight
      );

      const effectiveRainMm = this.irrigationService.calculateEffectiveRain(aggregated.averageRainMm, efficiency);
      const grossIrrigationNeedsMm = this.irrigationService.calculateIrrigationRequirement(
        eto,
        adjustedKc,
        efficiency
      );
      const irrigationNeedsMm = Math.max(0, grossIrrigationNeedsMm - effectiveRainMm);
      const coveredAreaM2 = this.plotAreaService.calculatePolygonAreaSquareMeters(irrigation.coveragePoints);
      const irrigationNeedsLiters = this.irrigationCoverageCalculationService.calculateLiters(
        irrigationNeedsMm,
        coveredAreaM2
      );
      const irrigationActiveMinutes =
        irrigation.flowRate > 0 ? (irrigationNeedsLiters / irrigation.flowRate) * 60 : 0;

      results.push({
        irrigationId: irrigation.id,
        irrigationType: irrigation.irrigationType,
        flowRate: irrigation.flowRate,
        coveredAreaM2: this.roundToTwo(coveredAreaM2),
        averageRainMm: this.roundToTwo(aggregated.averageRainMm),
        effectiveRainMm: this.roundToTwo(effectiveRainMm),
        irrigationNeedsMm: this.roundToTwo(irrigationNeedsMm),
        irrigationNeedsLiters: this.roundToTwo(irrigationNeedsLiters),
        irrigationActiveMinutes: this.roundToTwo(irrigationActiveMinutes),
        eto: this.roundToTwo(eto),
        adjustedKc: this.roundToTwo(adjustedKc),
      });
    }

    this.calculationResults.set(results);

    const plantationId = this.plantationId();
    if (!plantationId || results.length === 0) {
      return;
    }

    this.isSavingHistory.set(true);
    this.historyService
      .saveIrrigationExecution({
        plantationId,
        date: new Date(),
        data: this.irrigationCoverageCalculationService.toHistoryItems(results),
      })
      .pipe(finalize(() => this.isSavingHistory.set(false)))
      .subscribe({
        next: () => {
          this.feedbackMessage.set('Cálculo concluído e histórico salvo com sucesso.');
          this.toast.mostrar('Pronto! O cálculo de hoje foi salvo no histórico.');
          this.notifications.carregar().catch(() => {});
        },
        error: (error: unknown) => {
          console.error('Erro ao salvar historico de irrigação:', error);
          this.feedbackMessage.set(
            'Calculo concluido, mas nao foi possivel salvar no historico agora.'
          );
        },
      });
  }

  firstDayRain(result: WeatherPointResult): string {
    if (result.status !== 'ready' || !result.weatherData || result.weatherData.daily.length === 0) {
      return '-';
    }

    const firstDay = result.weatherData.daily[0];
    return (firstDay.rain ?? 0).toFixed(2);
  }

  trackCoverageByIrrigation(_: number, item: IrrigationCoveragePointMapping): string {
    return item.irrigationId;
  }

  trackCalculationResult(_: number, item: IrrigationCalculationResult): string {
    return item.irrigationId;
  }

  formatArea(value: number): string {
    return this.areaUnitPipe.transform(value);
  }

  formatVolume(value: number): string {
    return this.volumeUnitPipe.transform(value);
  }

  formatOperationTime(minutes: number): string {
    if (!Number.isFinite(minutes) || minutes <= 0) {
      return '-';
    }

    const roundedMinutes = Math.round(minutes);
    const hours = Math.floor(roundedMinutes / 60);
    const remainingMinutes = roundedMinutes % 60;

    if (hours === 0) {
      return `${roundedMinutes} min`;
    }

    if (remainingMinutes === 0) {
      return `${hours} h`;
    }

    return `${hours} h ${remainingMinutes} min`;
  }

  openInfoModal(type: 'area' | 'volume'): void {
    if (type === 'area') {
      this.unitInfoModal.set({
        title: 'Conversao de area',
        description:
          'Os valores sao convertidos automaticamente: m2 para ha a partir de 10.000 m2, e para km2 a partir de 1.000.000 m2.',
      });
      return;
    }

    this.unitInfoModal.set({
      title: 'Conversao de volume',
      description:
        'Os valores sao convertidos automaticamente: L para kL a partir de 1.000 L, e para ML a partir de 1.000.000 L.',
    });
  }

  closeInfoModal(): void {
    this.unitInfoModal.set(null);
  }

  private restoreTemporalData(plantationId: string): void {
    const snapshot = this.temporalStorageService.load(plantationId);
    if (!snapshot) {
      this.gridPoints.set([]);
      this.weatherByPoint.set([]);
      return;
    }

    this.gridPoints.set(snapshot.points.map((point) => ({ id: point.id, lat: point.lat, lon: point.lon })));
    this.weatherByPoint.set(snapshot.weatherByPoint);
    this.feedbackMessage.set('Pontos temporais restaurados do armazenamento local desta plantação.');
  }

  private persistTemporalSnapshot(points: GridPoint[], results: WeatherPointResult[]): void {
    const plantationId = this.plantationId();
    if (!plantationId) {
      return;
    }

    const temporalPoints: TemporalExtractionPoint[] = points.map((point, index) => ({
      id: point.id,
      lat: point.lat,
      lon: point.lon,
      label: `Ponto ${index + 1}`,
    }));

    const successPoints = results.filter((item) => item.status === 'ready').length;
    const snapshot: TemporalExtractionSnapshot = {
      plantationId,
      points: temporalPoints,
      weatherByPoint: results,
      metadata: {
        extractedAtIso: new Date().toISOString(),
        totalPoints: results.length,
        successPoints,
        failedPoints: results.length - successPoints,
      },
    };

    this.temporalStorageService.save(snapshot);
  }

  private clearCalculationState(): void {
    this.gridPoints.set([]);
    this.weatherByPoint.set([]);
    this.calculationResults.set([]);
    this.feedbackMessage.set(null);
  }

  private resetContextState(): void {
    this.plantationId.set(null);
    this.plantation.set(null);
    this.irrigations.set([]);
    this.vertices.set([]);
    this.clearCalculationState();
  }

  private roundToTwo(value: number): number {
    return Number(value.toFixed(2));
  }
}
