import { ChangeDetectionStrategy, Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { PlantationService } from '../../services/plantation.service';
import { corLavoura } from '../../../../core/ui/paginas';

@Component({
  selector: 'app-plantations-sidebar',
  imports: [CommonModule, RouterLink, RouterLinkActive],
  templateUrl: './plantations-sidebar.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlantationsSidebarComponent implements OnInit {
  private readonly plantationService = inject(PlantationService);

  readonly plantations = this.plantationService.plantations;
  readonly isLoading = this.plantationService.isLoading;
  readonly cor = corLavoura;

  ngOnInit(): void {
    this.plantationService.loadUserPlantations().subscribe();
  }
}
