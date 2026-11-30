import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, untracked } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { NotificationsService } from '../../../core/notifications/notifications.service';
import { TrashService } from '../../../core/trash/trash.service';
import { ThemeService } from '../../../core/ui/theme.service';
import { AssistantWidgetComponent } from '../assistant-widget/assistant-widget.component';
import { ConfirmDialogComponent } from '../shell/confirm-dialog.component';
import { ShellStateService } from '../shell/shell-state.service';
import { SidebarComponent } from '../shell/sidebar.component';
import { ToastsComponent } from '../shell/toasts.component';
import { TopbarComponent } from '../shell/topbar.component';

/** Atualiza avisos sozinho a cada 5 min (leituras novas, sensores sem sinal). */
const ATUALIZAR_MS = 5 * 60 * 1000;

@Component({
  selector: 'app-authenticated-layout',
  imports: [RouterOutlet, SidebarComponent, TopbarComponent, AssistantWidgetComponent, ToastsComponent, ConfirmDialogComponent],
  templateUrl: './authenticated-layout.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuthenticatedLayoutComponent {
  private readonly authService = inject(AuthService);
  private readonly notif = inject(NotificationsService);
  private readonly trash = inject(TrashService);
  readonly shell = inject(ShellStateService);

  readonly isAuthenticated = this.authService.isAuthenticated;

  constructor() {
    inject(ThemeService); // aplica tema e tamanho do texto já na abertura

    // cor da tela atual (barra de cima, ícones, chips) e menu recolhido
    effect(() => document.body.style.setProperty('--sec', this.shell.pagina().cor));
    effect(() => document.body.classList.toggle('recolhida', this.shell.recolhida()));

    // avisos e lixeira: ao entrar e sempre que algo vai/volta da lixeira
    effect(() => {
      const logado = this.isAuthenticated();
      this.trash.versao();
      untracked(() => {
        if (!logado) return this.notif.limpar();
        this.notif.carregar().catch((e) => console.error('Erro ao carregar avisos:', e));
        this.trash.carregar().catch((e) => console.error('Erro ao carregar a lixeira:', e));
      });
    });

    const timer = setInterval(() => {
      if (!document.hidden && this.isAuthenticated()) this.notif.carregar().catch(() => {});
    }, ATUALIZAR_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }
}
