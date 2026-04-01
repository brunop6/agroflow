import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { MapSidebarComponent } from './components/map-sidebar.component';

@Component({
  selector: 'app-map-layout',
  imports: [RouterOutlet, MapSidebarComponent],
  template: `
    <div class="map-layout">
      <app-map-sidebar />
      <main class="map-layout__main">
        <router-outlet />
      </main>
    </div>
  `,
  styles: [
    `
      .map-layout {
        display: flex;
        gap: 0;
        min-height: calc(100vh - var(--header-height));
      }

      .map-layout__main {
        flex: 1;
        overflow-y: auto;
        background: var(--gradient-hero);
      }

      @media (max-width: 1024px) {
        .map-layout {
          flex-direction: column;
        }

        .map-layout__main {
          min-height: auto;
        }
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MapLayoutComponent {}
