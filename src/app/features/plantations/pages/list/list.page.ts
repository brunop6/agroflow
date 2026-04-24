import { ChangeDetectionStrategy, Component, OnInit, inject } from '@angular/core';
import { Router } from '@angular/router';
import { PlantationService } from '../../services/plantation.service';
import { Plantation } from '../../models/plantation.model';

@Component({
  selector: 'app-plantations-list-page',
  imports: [],
  templateUrl: './list.page.html',
  styleUrl: './list.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlantationsListPage implements OnInit {
  private readonly plantationService = inject(PlantationService);
  private readonly router = inject(Router);

  readonly plantations = this.plantationService.plantations;
  readonly isLoading = this.plantationService.isLoading;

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

  deletePlantation(id: string): void {
    if (!confirm('Tem certeza que deseja deletar esta plantação?')) {
      return;
    }

    this.plantationService.deletePlantation(id).subscribe({
      next: () => {
        this.loadPlantations();
      },
      error: (error) => {
        console.error('Erro ao deletar plantação:', error);
      },
    });
  }
}
