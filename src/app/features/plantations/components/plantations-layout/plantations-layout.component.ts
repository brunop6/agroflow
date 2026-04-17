import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { PlantationsSidebarComponent } from '../plantations-sidebar/plantations-sidebar.component';

@Component({
  selector: 'app-plantations-layout',
  imports: [RouterOutlet, PlantationsSidebarComponent],
  templateUrl: './plantations-layout.component.html',
  styleUrl: './plantations-layout.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlantationsLayoutComponent {}
