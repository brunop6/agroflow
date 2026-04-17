import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { IRRIGATION_TYPES } from '../../../../../../core/irrigation/irrigation.interface';
import { PlantationIrrigationService } from '../../services/plantation-irrigation.service';
import { PlantationService } from '../../../../services/plantation.service';
import { CreatePlantationIrrigationInput } from '../../../../models/irrigation.model';
import { GeoPoint } from '../../../../models/plantation.model';
import { MapSelectorComponent } from '../../../../../../shared/components/map/map.component';
import { MapCoordinate } from '../../../../../../shared/components/map/map.models';
import { PlotAreaService } from '../../../overview/services/plot-area.service';

@Component({
  selector: 'app-irrigation-create-page',
  imports: [CommonModule, ReactiveFormsModule, MapSelectorComponent],
  templateUrl: './irrigation-create.page.html',
  styleUrl: './irrigation-create.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IrrigationCreatePage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly formBuilder = inject(FormBuilder);
  private readonly plantationService = inject(PlantationService);
  private readonly plantationIrrigationService = inject(PlantationIrrigationService);
  private readonly plotAreaService = inject(PlotAreaService);

  readonly irrigationTypes = IRRIGATION_TYPES;
  readonly plantationId = signal<string | null>(null);
  readonly plantationBoundary = signal<MapCoordinate[]>([]);
  readonly coverageVertices = signal<MapCoordinate[]>([]);
  readonly isLoadingPlantation = signal(false);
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
    if (!plantationId) {
      this.errorMessage.set('Plantacao nao informada na rota.');
      return;
    }

    this.plantationId.set(plantationId);
    this.loadPlantationBoundary(plantationId);
  }

  private loadPlantationBoundary(plantationId: string): void {
    this.isLoadingPlantation.set(true);

    this.plantationService.getPlantationById(plantationId).subscribe({
      next: (plantation) => {
        this.isLoadingPlantation.set(false);
        if (!plantation) {
          this.errorMessage.set('Plantacao nao encontrada.');
          return;
        }

        this.plantationBoundary.set(
          plantation.boundaryPoints.map((point) => ({ lat: point.lat, lon: point.lon }))
        );
      },
      error: (error) => {
        console.error('Erro ao carregar plantacao:', error);
        this.errorMessage.set('Nao foi possivel carregar a area da plantacao.');
        this.isLoadingPlantation.set(false);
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

  createIrrigation(): void {
    if (this.form.invalid || !this.isCoverageInsidePlantation()) {
      this.errorMessage.set(
        'Selecione um tipo, informe a vazao e desenhe uma cobertura totalmente dentro da plantacao.'
      );
      return;
    }

    const plantationId = this.plantationId();
    if (!plantationId) {
      this.errorMessage.set('Plantacao nao informada na rota.');
      return;
    }

    this.isSaving.set(true);
    this.errorMessage.set(null);

    const input: CreatePlantationIrrigationInput = {
      irrigationType: this.form.get('irrigationType')?.value,
      flowRate: Number(this.form.get('flowRate')?.value),
      coveragePoints: this.coverageVertices().map((point) => ({
        lat: point.lat,
        lon: point.lon,
      } as GeoPoint)),
    };

    this.plantationIrrigationService.createIrrigation(plantationId, input).subscribe({
      next: () => {
        this.isSaving.set(false);
        this.router.navigate(['/plantations', 'irrigations', plantationId]);
      },
      error: (error) => {
        console.error('Erro ao criar irrigacao:', error);
        this.errorMessage.set('Nao foi possivel salvar o sistema de irrigacao.');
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

    this.router.navigate(['/plantations', 'irrigations', plantationId]);
  }
}
