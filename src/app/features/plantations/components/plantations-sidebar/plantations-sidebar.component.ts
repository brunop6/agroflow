import { ChangeDetectionStrategy, Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { PlantationService } from '../../services/plantation.service';

@Component({
  selector: 'app-plantations-sidebar',
  imports: [CommonModule, RouterLink, RouterLinkActive],
  templateUrl: './plantations-sidebar.component.html',
  styleUrl: './plantations-sidebar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlantationsSidebarComponent implements OnInit {
  private readonly plantationService = inject(PlantationService);

  readonly plantations = this.plantationService.plantations;
  readonly isLoading = this.plantationService.isLoading;

  ngOnInit(): void {
    this.plantationService.loadUserPlantations().subscribe();
  }
}
