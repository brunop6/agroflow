import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';

@Component({
  selector: 'app-authenticated-header',
  imports: [CommonModule, RouterLink],
  template: `
    <header class="authenticated-header" role="banner">
      <div class="authenticated-header__content">
        <a class="app-logo-lockup" routerLink="/dashboard" aria-label="Ir para o dashboard">
          <img
            src="/logos/logo-mark-color.svg"
            alt="Logo Agroflow"
            width="40"
            height="40"
            class="authenticated-header__logo"
          />
          <span class="brand-wordmark">Agro<span>flow</span></span>
        </a>

        @if (currentUserData(); as user) {
          <a class="authenticated-header__profile" routerLink="/profile" aria-label="Acessar perfil do usuário">
            @if (user.avatarUrl) {
              <img
                [src]="user.avatarUrl"
                alt="Avatar de {{ user.firstName }}"
                width="40"
                height="40"
                class="authenticated-header__avatar"
              />
            } @else {
              <div class="authenticated-header__avatar authenticated-header__avatar--fallback">
                {{ user.firstName.charAt(0) ?? '?' }}
              </div>
            }
            <span class="authenticated-header__user-name">{{ user.firstName }}</span>
          </a>
        }
      </div>
    </header>
  `,
  styles: [
    `
      .authenticated-header {
        position: sticky;
        top: 0;
        z-index: 1000;
        background: var(--gradient-surface);
        border-bottom: 1px solid var(--color-border);
        box-shadow: var(--shadow-card);
        height: var(--header-height);
        display: flex;
        align-items: center;
        padding: 0 var(--spacing-md);
      }

      .authenticated-header__content {
        width: 100%;
        max-width: var(--container-width-wide);
        margin-inline: auto;
        padding-inline: var(--spacing-sm);
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: var(--spacing-md);
      }

      .app-logo-lockup {
        display: flex;
        align-items: center;
        gap: var(--spacing-sm);
        text-decoration: none;
        color: inherit;
        transition: opacity 180ms ease;

        &:hover {
          opacity: 0.8;
        }

        &:focus-visible {
          outline: 3px solid rgba(42, 157, 143, 0.24);
          outline-offset: 3px;
          border-radius: var(--radius-sm);
        }
      }

      .authenticated-header__logo {
        display: block;
        max-width: 100%;
      }

      .authenticated-header__profile {
        display: flex;
        align-items: center;
        gap: var(--spacing-xs);
        padding: var(--spacing-xs);
        border-radius: var(--radius-md);
        text-decoration: none;
        color: inherit;
        transition: background-color 180ms ease;

        &:hover {
          background-color: rgba(42, 157, 143, 0.06);
        }

        &:focus-visible {
          outline: 3px solid rgba(42, 157, 143, 0.24);
          outline-offset: 3px;
        }
      }

      .authenticated-header__avatar {
        width: 2.5rem;
        height: 2.5rem;
        border-radius: var(--radius-md);
        object-fit: cover;

        &--fallback {
          background: linear-gradient(135deg, var(--color-secondary) 0%, var(--color-primary) 100%);
          color: white;
          display: flex;
          align-items: center;
          justify-content: center;
          font-family: var(--font-heading);
          font-weight: 600;
          font-size: 1rem;
        }
      }

      .authenticated-header__user-name {
        font-family: var(--font-heading);
        font-size: var(--font-size-small);
        font-weight: 600;
        color: var(--color-text-main);

        @media (max-width: 768px) {
          display: none;
        }
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuthenticatedHeaderComponent {
  private readonly authService = inject(AuthService);

  readonly currentUserData = this.authService.currentUserData;
}
