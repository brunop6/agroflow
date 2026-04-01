import { ChangeDetectionStrategy, Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { PlantationService } from '../../core/plantations/plantation.service';
import { Plantation } from '../../core/models/plantation.model';

@Component({
  selector: 'app-map-sidebar',
  imports: [CommonModule, RouterLink, RouterLinkActive],
  template: `
    <aside class="map-sidebar" role="complementary" aria-label="Menu de plantações">
      <div class="map-sidebar__header">
        <h2 class="map-sidebar__title">Plantações</h2>
      </div>

      <nav class="map-sidebar__nav">
        @if (isLoading()) {
          <p class="map-sidebar__empty">Carregando...</p>
        } @else if (plantations().length === 0) {
          <p class="map-sidebar__empty">Nenhuma plantação cadastrada</p>
        } @else {
          <ul class="map-sidebar__list">
            @for (plantation of plantations(); track plantation.id) {
              <li>
                <a
                  [routerLink]="['/map', 'edit', plantation.id]"
                  routerLinkActive="active"
                  class="map-sidebar__link"
                >
                  <span class="map-sidebar__link-name">{{ plantation.name }}</span>
                  <span class="map-sidebar__link-type">
                    Kc {{ plantation.baseKc }} | U {{ plantation.minMoisture }}%-{{ plantation.maxMoisture }}%
                  </span>
                </a>
              </li>
            }
          </ul>
        }
      </nav>

      <div class="map-sidebar__footer">
        <a routerLink="/map/create" class="btn btn-primary" style="width: 100%">
          + Novo
        </a>
      </div>
    </aside>
  `,
  styles: [
    `
      .map-sidebar {
        display: flex;
        flex-direction: column;
        gap: var(--spacing-md);
        padding: var(--spacing-md);
        background: var(--gradient-surface);
        border-right: 1px solid var(--color-border);
        min-width: 16rem;
        max-width: 22rem;
        height: calc(100vh - var(--header-height));
        overflow-y: auto;

        @media (max-width: 1024px) {
          display: none;
        }
      }

      .map-sidebar__header {
        padding-bottom: var(--spacing-sm);
        border-bottom: 1px solid var(--color-border);
      }

      .map-sidebar__title {
        font-size: var(--font-size-h3);
        font-weight: 600;
        color: var(--color-primary);
        margin: 0;
      }

      .map-sidebar__nav {
        flex: 1;
        overflow-y: auto;
      }

      .map-sidebar__list {
        list-style: none;
        padding: 0;
        margin: 0;
        display: flex;
        flex-direction: column;
        gap: var(--spacing-xs);
      }

      .map-sidebar__link {
        display: block;
        padding: var(--spacing-sm);
        border-radius: var(--radius-md);
        border: 1px solid var(--color-border);
        background: rgba(255, 255, 255, 0.5);
        text-decoration: none;
        color: var(--color-text-main);
        transition: all 180ms ease;
        cursor: pointer;

        &:hover {
          background: rgba(42, 157, 143, 0.06);
          border-color: var(--color-secondary);
        }

        &:focus-visible {
          outline: 3px solid rgba(42, 157, 143, 0.24);
          outline-offset: 3px;
        }

        &.active {
          background: rgba(42, 157, 143, 0.12);
          border-color: var(--color-secondary);
          font-weight: 600;
        }
      }

      .map-sidebar__link-name {
        display: block;
        font-family: var(--font-heading);
        font-size: var(--font-size-small);
        font-weight: 600;
        color: var(--color-primary);
      }

      .map-sidebar__link-type {
        display: block;
        font-size: 0.75rem;
        color: var(--color-text-soft);
        margin-top: 0.25rem;
      }

      .map-sidebar__empty {
        text-align: center;
        color: var(--color-text-soft);
        font-size: var(--font-size-small);
        padding: var(--spacing-md) 0;
        margin: 0;
      }

      .map-sidebar__footer {
        margin-top: auto;
        padding-top: var(--spacing-md);
        border-top: 1px solid var(--color-border);
      }
    `,
  ],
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
