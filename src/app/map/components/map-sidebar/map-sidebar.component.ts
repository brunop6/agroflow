import { ChangeDetectionStrategy, Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { PlantationService } from '../../../core/plantations/plantation.service';

@Component({
  selector: 'app-map-sidebar',
  imports: [CommonModule, RouterLink, RouterLinkActive],
  templateUrl: './map-sidebar.component.html',
  styleUrl: './map-sidebar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MapSidebarComponent implements OnInit {
  private readonly plantationService = inject(PlantationService);

  readonly plantations = this.plantationService.plantations;
  readonly isLoading = this.plantationService.isLoading;

  ngOnInit(): void {
    this.plantationService.loadUserPlantations().subscribe();
  }
}
