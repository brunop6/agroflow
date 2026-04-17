import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { MapSidebarComponent } from '../../components/map-sidebar/map-sidebar.component';

@Component({
  selector: 'app-map-layout',
  imports: [RouterOutlet, MapSidebarComponent],
  templateUrl: './map-layout.component.html',
  styleUrl: './map-layout.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MapLayoutComponent {}
