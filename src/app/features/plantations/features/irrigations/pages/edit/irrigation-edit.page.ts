import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { IRRIGATION_TYPES } from '../../../../../../core/irrigation/irrigation.interface';
import { PlantationIrrigationService } from '../../services/plantation-irrigation.service';
import { PlantationService } from '../../../../services/plantation.service';
import { GeoPoint } from '../../../../models/plantation.model';
import { UpdatePlantationIrrigationInput } from '../../../../models/irrigation.model';
import { MapSelectorComponent } from '../../../../../../shared/components/map/map.component';
import { MapCoordinate } from '../../../../../../shared/components/map/map.models';
import { PlotAreaService } from '../../../overview/services/plot-area.service';

@Component({
  selector: 'app-irrigation-edit-page',
  imports: [CommonModule, ReactiveFormsModule, MapSelectorComponent],
  templateUrl: './irrigation-edit.page.html',
  styleUrl: './irrigation-edit.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IrrigationEditPage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly formBuilder = inject(FormBuilder);
  private readonly plantationService = inject(PlantationService);
  private readonly plantationIrrigationService = inject(PlantationIrrigationService);
  private readonly plotAreaService = inject(PlotAreaService);

  readonly irrigationTypes = IRRIGATION_TYPES;
  readonly plantationId = signal<string | null>(null);
  readonly irrigationId = signal<string | null>(null);
  readonly plantationBoundary = signal<MapCoordinate[]>([]);
  readonly coverageVertices = signal<MapCoordinate[]>([]);
  readonly isLoading = signal(false);
  readonly isSaving = signal(false);
  readonly errorMessage = signal<string | null>(null);

  form: FormGroup = this.formBuilder.group({
    irrigationType: [IRRIGATION_TYPES[0], [Validators.required]],
    flowRate: [1200, [Validators.required, Validators.min(0.1)]],
  });

  readonly isCoverageValid = computed(() => this.plotAreaService.isValidPolygon(this.coverageVertices()));
  readonly isCoverageInsidePlantation = computed(() => {
    if (!this.isCoverageValid()) {
      return false;
    }

    return this.plotAreaService.isPolygonInsidePolygon(
      this.coverageVertices(),
      this.plantationBoundary()
    );
  });

  constructor() {
    const plantationId = this.route.snapshot.paramMap.get('plantationId');
    const irrigationId = this.route.snapshot.paramMap.get('irrigationId');

    if (!plantationId || !irrigationId) {
      this.errorMessage.set('Parametros de rota invalidos para edicao de irrigacao.');
      return;
    }

    this.plantationId.set(plantationId);
    this.irrigationId.set(irrigationId);
    this.loadData(plantationId, irrigationId);
  }

  private loadData(plantationId: string, irrigationId: string): void {
    this.isLoading.set(true);

    this.plantationService.getPlantationById(plantationId).subscribe({
      next: (plantation) => {
        if (!plantation) {
          this.errorMessage.set('Plantacao nao encontrada.');
          this.isLoading.set(false);
          return;
        }

        this.plantationBoundary.set(
          plantation.boundaryPoints.map((point) => ({ lat: point.lat, lon: point.lon }))
        );

        this.plantationIrrigationService.getIrrigationById(plantationId, irrigationId).subscribe({
          next: (irrigation) => {
            this.isLoading.set(false);
            if (!irrigation) {
              this.errorMessage.set('Sistema de irrigacao nao encontrado.');
              return;
            }

            this.form.patchValue({
              irrigationType: irrigation.irrigationType,
              flowRate: irrigation.flowRate,
            });

            this.coverageVertices.set(
              irrigation.coveragePoints.map((point) => ({ lat: point.lat, lon: point.lon }))
            );
          },
          error: (error) => {
            console.error('Erro ao carregar irrigacao:', error);
            this.errorMessage.set('Nao foi possivel carregar o sistema de irrigacao.');
            this.isLoading.set(false);
          },
        });
      },
      error: (error) => {
        console.error('Erro ao carregar plantacao:', error);
        this.errorMessage.set('Nao foi possivel carregar a area da plantacao.');
        this.isLoading.set(false);
      },
    });
  }

  onCoverageVertexAdded(vertex: MapCoordinate): void {
    this.coverageVertices.update((items) => [...items, vertex]);
    this.errorMessage.set(null);
  }

  onClearCoverage(): void {
    this.coverageVertices.set([]);
  }

  updateIrrigation(): void {
    if (this.form.invalid || !this.isCoverageInsidePlantation()) {
      this.errorMessage.set(
        'Selecione um tipo, informe a vazao e mantenha a cobertura totalmente dentro da plantacao.'
      );
      return;
    }

    const plantationId = this.plantationId();
    const irrigationId = this.irrigationId();
    if (!plantationId || !irrigationId) {
      this.errorMessage.set('Parametros de rota invalidos para edicao de irrigacao.');
      return;
    }

    this.errorMessage.set(null);
    this.isSaving.set(true);

    const input: UpdatePlantationIrrigationInput = {
      irrigationType: this.form.get('irrigationType')?.value,
      flowRate: Number(this.form.get('flowRate')?.value),
      coveragePoints: this.coverageVertices().map((point) => ({
        lat: point.lat,
        lon: point.lon,
      } as GeoPoint)),
    };

    this.plantationIrrigationService.updateIrrigation(plantationId, irrigationId, input).subscribe({
      next: () => {
        this.isSaving.set(false);
        this.router.navigate(['/plantations', plantationId, 'irrigations']);
      },
      error: (error) => {
        console.error('Erro ao atualizar irrigacao:', error);
        this.errorMessage.set('Nao foi possivel atualizar o sistema de irrigacao.');
        this.isSaving.set(false);
      },
    });
  }

  cancel(): void {
    const plantationId = this.plantationId();
    if (!plantationId) {
      this.router.navigate(['/plantations', 'list']);
      return;
    }

    this.router.navigate(['/plantations', plantationId, 'irrigations']);
  }
}
