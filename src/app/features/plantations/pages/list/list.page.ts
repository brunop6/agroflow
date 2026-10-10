import { ChangeDetectionStrategy, Component, OnInit, inject } from '@angular/core';
import { Router } from '@angular/router';
import { PlantationService } from '../../services/plantation.service';
import { Plantation } from '../../models/plantation.model';
import { TrashActionsService } from '../../../../core/trash/trash-actions.service';
import { corLavoura } from '../../../../core/ui/paginas';

@Component({
  selector: 'app-plantations-list-page',
  imports: [],
  templateUrl: './list.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlantationsListPage implements OnInit {
  private readonly plantationService = inject(PlantationService);
  private readonly router = inject(Router);
  private readonly trash = inject(TrashActionsService);

  readonly plantations = this.plantationService.plantations;
  readonly isLoading = this.plantationService.isLoading;
  readonly cor = corLavoura;

  ngOnInit(): void {
    this.loadPlantations();
  }

  loadPlantations(): void {
    this.plantationService.loadUserPlantations().subscribe({
      error: (error) => {
        console.error('Erro ao carregar plantações:', error);
      },
    });
  }

  goToCreate(): void {
    this.router.navigate(['/plantations', 'create']);
  }

  goToEdit(plantation: Plantation): void {
    this.router.navigate(['/plantations', plantation.id, 'edit']);
  }

  goToOverview(plantation: Plantation): void {
    this.router.navigate(['/plantations', plantation.id, 'overview']);
  }

  goToIrrigation(plantation: Plantation): void {
    this.router.navigate(['/plantations', plantation.id, 'irrigations']);
  }

  /** Vai para a lixeira (dá para desfazer); os sistemas de irrigação vão junto. */
  deletePlantation(plantation: Plantation): void {
    this.trash.excluir('lavoura', plantation.id, plantation.name, {
      consequencias: [
        { icone: 'shower', texto: 'Os sistemas de irrigação dela também saem de cena (e voltam juntos se você restaurar).' },
        { icone: 'sensors', texto: 'Os sensores continuam cadastrados.' },
        { icone: 'history', texto: 'O histórico de irrigação dela é mantido.' },
      ],
      depois: () => this.loadPlantations(),
    });
  }
}
