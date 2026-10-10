import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Functions, httpsCallable } from '@angular/fire/functions';
import { EMPTY, forkJoin } from 'rxjs';
import { distinctUntilChanged, map, switchMap } from 'rxjs/operators';
import { PlantationService } from '../../../../services/plantation.service';
import { Plantation } from '../../../../models/plantation.model';
import { PlantationIrrigationService } from '../../../irrigations/services/plantation-irrigation.service';
import { PlantationIrrigation } from '../../../../models/irrigation.model';
import { MapCoordinate } from '../../../../../../shared/components/map/map.models';
import { OverviewMapComponent } from '../../components/overview-map/overview-map.component';
import { IrrigationTemporalStorageService } from '../../../irrigation-control/services/irrigation-temporal-storage.service';

interface OverviewPoint {
  id: string;
  lat: number;
  lon: number;
  label: string;
}

@Component({
  selector: 'app-plantation-overview-page',
  imports: [CommonModule, RouterLink, OverviewMapComponent],
  templateUrl: './overview.page.html',
  styleUrl: './overview.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlantationOverviewPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly plantationService = inject(PlantationService);
  private readonly plantationIrrigationService = inject(PlantationIrrigationService);
  private readonly temporalStorageService = inject(IrrigationTemporalStorageService);
  private readonly functions = inject(Functions);
  private readonly callGenerateReport = httpsCallable<
    { plantationId: string },
    { fileName: string; pdfBase64: string }
  >(this.functions, 'generatePlantationReport');

  readonly plantationId = signal<string | null>(null);
  readonly plantation = signal<Plantation | null>(null);
  readonly isLoading = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly isGeneratingReport = signal(false);

  readonly irrigations = computed(() => {
    const plantationId = this.plantationId();
    if (!plantationId) {
      return [];
    }

    return this.plantationIrrigationService.getCachedIrrigations(plantationId);
  });

  readonly irrigationTypeSummary = computed(() => {
    const countByType = new Map<string, number>();

    for (const irrigation of this.irrigations()) {
      const currentCount = countByType.get(irrigation.irrigationType) ?? 0;
      countByType.set(irrigation.irrigationType, currentCount + 1);
    }

    return Array.from(countByType.entries()).map(([type, count]) => ({ type, count }));
  });

  readonly plantationBoundary = computed<MapCoordinate[]>(() => {
    const plantation = this.plantation();
    if (!plantation) {
      return [];
    }

    return plantation.boundaryPoints.map((point) => ({ lat: point.lat, lon: point.lon }));
  });

  readonly irrigationPolygons = computed<MapCoordinate[][]>(() =>
    this.irrigations().map((irrigation) =>
      irrigation.coveragePoints.map((point) => ({ lat: point.lat, lon: point.lon }))
    )
  );

  // Placeholder tipado para futura integração de sensores persistidos.
  readonly sensorPoints = signal<OverviewPoint[]>([]);
  readonly temporalExtractionPoints = signal<OverviewPoint[]>([]);

  ngOnInit(): void {
    this.route.paramMap
      .pipe(
        map((params) => params.get('plantationId')),
        distinctUntilChanged(),
        switchMap((plantationId) => {
          if (!plantationId) {
            this.plantationId.set(null);
            this.plantation.set(null);
            this.errorMessage.set('Plantação nao informada na rota.');
            return EMPTY;
          }

          this.plantationId.set(plantationId);
          this.plantation.set(null);
          this.temporalExtractionPoints.set([]);
          this.errorMessage.set(null);
          this.isLoading.set(true);

          return forkJoin({
            plantation: this.plantationService.getPlantationById(plantationId),
            irrigations: this.plantationIrrigationService.loadPlantationIrrigations(plantationId),
          });
        })
      )
      .subscribe({
        next: (result) => {
          if (!result) {
            this.isLoading.set(false);
            return;
          }

          if (!result.plantation) {
            this.errorMessage.set('Plantação nao encontrada.');
            this.isLoading.set(false);
            return;
          }

          this.plantation.set(result.plantation);
          this.temporalExtractionPoints.set(this.loadTemporalPoints(result.plantation.id));
          this.isLoading.set(false);
        },
        error: (error: unknown) => {
          console.error('Erro ao carregar overview da plantação:', error);
          this.errorMessage.set('Nao foi possivel carregar a visao geral da plantação.');
          this.isLoading.set(false);
        },
      });
  }

  async downloadReport(): Promise<void> {
    const plantationId = this.plantationId();
    if (!plantationId || this.isGeneratingReport()) return;

    this.isGeneratingReport.set(true);
    try {
      const res = await this.callGenerateReport({ plantationId });
      const { fileName, pdfBase64 } = res.data;
      const bytes = Uint8Array.from(atob(pdfBase64), (c) => c.charCodeAt(0));
      const blob = new Blob([bytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Erro ao gerar relatório PDF:', error);
      this.errorMessage.set('Não foi possível gerar o relatório em PDF agora.');
    } finally {
      this.isGeneratingReport.set(false);
    }
  }

  trackIrrigationById(_: number, irrigation: PlantationIrrigation): string {
    return irrigation.id;
  }

  trackIrrigationType(_: number, item: { type: string; count: number }): string {
    return item.type;
  }

  private loadTemporalPoints(plantationId: string): OverviewPoint[] {
    const snapshot = this.temporalStorageService.load(plantationId);
    if (!snapshot) {
      return [];
    }

    return snapshot.points.map((point, index) => ({
      id: point.id,
      lat: point.lat,
      lon: point.lon,
      label: point.label || `Ponto ${index + 1}`,
    }));
  }
}
