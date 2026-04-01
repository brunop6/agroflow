import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { AuthenticatedHeaderComponent } from './authenticated-header.component';

@Component({
  selector: 'app-authenticated-layout',
  imports: [RouterOutlet, AuthenticatedHeaderComponent],
  template: `
    @if (isAuthenticated()) {
      <div class="authenticated-layout">
        <app-authenticated-header />
        <main class="authenticated-layout__main">
          <router-outlet />
        </main>
      </div>
    } @else {
      <router-outlet />
    }
  `,
  styles: [
    `
      .authenticated-layout {
        display: flex;
        flex-direction: column;
        min-height: 100dvh;
      }

      .authenticated-layout__main {
        flex: 1;
        overflow-y: auto;
        background: var(--gradient-hero);
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuthenticatedLayoutComponent {
  private readonly authService = inject(AuthService);

  readonly isAuthenticated = this.authService.isAuthenticated;
}
