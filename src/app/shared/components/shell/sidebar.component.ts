import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { NotificationsService } from '../../../core/notifications/notifications.service';
import { Pagina, PAGINAS } from '../../../core/ui/paginas';
import { TrashService } from '../../../core/trash/trash.service';
import { ShellStateService } from './shell-state.service';

interface ItemMenu {
  pagina: Pagina;
  contador: number;
  neutro?: boolean;
}

/** Menu principal: cada tela com cor + ícone + dica, e contadores do que pede atenção. */
@Component({
  selector: 'app-sidebar',
  imports: [RouterLink, NgTemplateOutlet],
  templateUrl: './sidebar.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SidebarComponent {
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly avisos = inject(NotificationsService);
  private readonly trash = inject(TrashService);
  readonly shell = inject(ShellStateService);

  readonly principais = computed<ItemMenu[]>(() => {
    const c = this.avisos.contadores();
    return [
      { pagina: PAGINAS.inicio, contador: c.inicio },
      { pagina: PAGINAS.lavouras, contador: 0 },
      { pagina: PAGINAS.irrigacao, contador: 0 },
      { pagina: PAGINAS.sensores, contador: c.sensores },
      { pagina: PAGINAS.agua, contador: c.agua },
      { pagina: PAGINAS.historico, contador: 0 },
    ];
  });

  readonly extras = computed<ItemMenu[]>(() => [
    { pagina: PAGINAS.lixeira, contador: this.trash.itens().length, neutro: true },
    { pagina: PAGINAS.ajuda, contador: 0 },
    ...(this.auth.isAdmin() ? [{ pagina: PAGINAS.admin, contador: 0 }] : []),
  ]);

  /** Recolhida (só no computador): o logo expande. Expandida: o logo leva ao Início. */
  clicarLogo(e: Event): void {
    e.preventDefault();
    if (this.shell.recolhida() && innerWidth > 1000) this.shell.alternarRecolhida();
    else this.router.navigateByUrl(PAGINAS.inicio.rota);
  }
}
