import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { finalize } from 'rxjs';
import { PlantationService } from '../../services/plantation.service';
import { MapSelectorComponent } from '../../../../shared/components/map/map.component';
import { LocationSearchResult, MapBoundingBox, MapCoordinate } from '../../../../shared/components/map/map.models';
import { NominatimService } from '../../features/overview/services/nominatim.service';
import { PlotAreaService } from '../../features/overview/services/plot-area.service';
import { CreatePlantationInput, GeoPoint } from '../../models/plantation.model';

@Component({
  selector: 'app-plantations-create-page',
  imports: [CommonModule, ReactiveFormsModule, MapSelectorComponent],
  templateUrl: './create.page.html',
  styleUrl: './create.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlantationsCreatePage implements OnInit {
  private readonly plantationService = inject(PlantationService);
  private readonly nominatimService = inject(NominatimService);
  private readonly plotAreaService = inject(PlotAreaService);
  private readonly formBuilder = inject(FormBuilder);
  private readonly router = inject(Router);

  readonly vertices = signal<MapCoordinate[]>([]);
  readonly locationResults = signal<LocationSearchResult[]>([]);
  readonly selectedLocation = signal<LocationSearchResult | null>(null);
  readonly mapFocusBounds = signal<MapBoundingBox | null>(null);
  readonly locationQuery = signal('');
  readonly isLoading = signal(false);
  readonly isSearchingLocation = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly feedbackMessage = signal<string | null>(null);

  form!: FormGroup;

  ngOnInit(): void {
    this.initializeForm();
  }

  private initializeForm(): void {
    this.form = this.formBuilder.group({
      name: ['', [Validators.required, Validators.minLength(3)]],
      baseKc: [0.7, [Validators.required, Validators.min(0)]],
      maxHeight: [1, [Validators.required, Validators.min(0)]],
      minMoisture: [30, [Validators.required, Validators.min(0), Validators.max(100)]],
      maxMoisture: [70, [Validators.required, Validators.min(0), Validators.max(100)]],
    });
  }

  onVertexAdded(vertex: MapCoordinate): void {
    this.vertices.update((items) => [...items, vertex]);
    this.feedbackMessage.set(null);
  }

  onClearPolygon(): void {
    this.vertices.set([]);
    this.feedbackMessage.set(null);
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

  get isPolygonValid(): boolean {
    return this.plotAreaService.isValidPolygon(this.vertices());
  }

  async createPlantation(): Promise<void> {
    if (this.form.invalid || !this.isPolygonValid) {
      this.errorMessage.set('Preencha o nome e desenhe um polígono válido (mínimo 3 vértices).');
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set(null);

    const input: CreatePlantationInput = {
      name: this.form.get('name')?.value,
      boundaryPoints: this.vertices().map((v) => ({ lat: v.lat, lon: v.lon } as GeoPoint)),
      baseKc: Number(this.form.get('baseKc')?.value),
      maxHeight: Number(this.form.get('maxHeight')?.value),
      minMoisture: Number(this.form.get('minMoisture')?.value),
      maxMoisture: Number(this.form.get('maxMoisture')?.value),
    };

    this.plantationService.createPlantation(input).subscribe({
      next: () => {
        this.isLoading.set(false);
        this.router.navigate(['/plantations', 'list']);
      },
      error: (error) => {
        this.isLoading.set(false);
        this.errorMessage.set('Erro ao criar plantação. Tente novamente.');
        console.error('Erro:', error);
      },
    });
  }

  cancel(): void {
    this.router.navigate(['/plantations', 'list']);
  }
}
