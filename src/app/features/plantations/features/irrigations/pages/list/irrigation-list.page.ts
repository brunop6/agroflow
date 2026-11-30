import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { PlantationService } from '../../../../services/plantation.service';
import { PlantationIrrigationService } from '../../services/plantation-irrigation.service';
import { Plantation } from '../../../../models/plantation.model';
import { EMPTY, forkJoin } from 'rxjs';
import { distinctUntilChanged, map, switchMap } from 'rxjs/operators';
import { TrashActionsService } from '../../../../../../core/trash/trash-actions.service';

@Component({
  selector: 'app-irrigation-list-page',
  imports: [CommonModule],
  templateUrl: './irrigation-list.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IrrigationListPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly plantationService = inject(PlantationService);
  private readonly plantationIrrigationService = inject(PlantationIrrigationService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly trash = inject(TrashActionsService);

  readonly plantationId = signal<string | null>(null);
  readonly plantation = signal<Plantation | null>(null);
  readonly errorMessage = signal<string | null>(null);
  readonly isLoadingPlantation = signal(false);

  readonly irrigations = computed(() => {
    const plantationId = this.plantationId();
    if (!plantationId) {
      return [];
    }

    return this.plantationIrrigationService.getCachedIrrigations(plantationId);
  });

  readonly isLoading = computed(
    () => this.isLoadingPlantation() || this.plantationIrrigationService.isLoading()
  );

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
          this.errorMessage.set(null);
          this.isLoadingPlantation.set(true);

          return forkJoin({
            plantation: this.plantationService.getPlantationById(plantationId),
            irrigations: this.plantationIrrigationService.loadPlantationIrrigations(plantationId),
          });
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (result) => {
          if (!result) {
            this.isLoadingPlantation.set(false);
            return;
          }

          if (!result.plantation) {
            this.errorMessage.set('Plantação nao encontrada.');
            this.isLoadingPlantation.set(false);
            return;
          }

          this.plantation.set(result.plantation);
          this.isLoadingPlantation.set(false);
        },
        error: (error) => {
          console.error('Erro ao carregar irrigações da plantação:', error);
          this.errorMessage.set('Nao foi possivel carregar as irrigações desta plantação.');
          this.isLoadingPlantation.set(false);
        },
      });
  }

  goToCreate(): void {
    const plantationId = this.plantationId();
    if (!plantationId) {
      return;
    }

    this.router.navigate(['/plantations', plantationId, 'irrigations', 'create']);
  }

  goToEdit(irrigationId: string): void {
    const plantationId = this.plantationId();
    if (!plantationId) {
      return;
    }

    this.router.navigate(['/plantations', plantationId, 'irrigations', 'edit', irrigationId]);
  }

  /** Vai para a lixeira (dá para desfazer). */
  deleteIrrigation(irrigationId: string): void {
    const plantationId = this.plantationId();
    if (!plantationId) {
      return;
    }
    const irrigation = this.irrigations().find((i) => i.id === irrigationId);
    const recarregar = () => this.plantationIrrigationService.loadPlantationIrrigations(plantationId).subscribe();

    this.trash.excluir('irrigacao', irrigationId, irrigation?.irrigationType ?? 'Sistema de irrigação', {
      plantationId,
      consequencias: [{ icone: 'history', texto: 'O histórico de irrigação deste sistema é mantido.' }],
      depois: recarregar,
    });
  }

  backToPlantations(): void {
    const plantationId = this.plantationId();
    if (!plantationId) {
      this.router.navigate(['/plantations', 'list']);
      return;
    }

    this.router.navigate(['/plantations', plantationId, 'overview']);
  }
}
