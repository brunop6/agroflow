import { ChangeDetectionStrategy, Component, ElementRef, HostListener, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { AuthSessionService } from '../../../core/auth/auth-session.service';
import { Aviso, NotificationsService } from '../../../core/notifications/notifications.service';
import { TAMANHOS_TEXTO, ThemeService } from '../../../core/ui/theme.service';
import { ToastService } from '../../../core/ui/toast.service';
import { ShellStateService } from './shell-state.service';
import { UserAvatarComponent } from '../user-avatar/user-avatar.component';

/** Barra de cima: nome/ícone da tela, situação geral, tema, avisos (sino) e menu do perfil. */
@Component({
  selector: 'app-topbar',
  imports: [RouterLink, UserAvatarComponent],
  templateUrl: './topbar.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TopbarComponent {
  private readonly router = inject(Router);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly session = inject(AuthSessionService);
  private readonly toast = inject(ToastService);
  readonly auth = inject(AuthService);
  readonly shell = inject(ShellStateService);
  readonly tema = inject(ThemeService);
  readonly notif = inject(NotificationsService);

  readonly popup = signal<'sino' | 'perfil' | null>(null);
  readonly ultimoTexto = TAMANHOS_TEXTO.length - 1;

  readonly status = computed(() => {
    const n = this.notif.urgentes().length;
    return n
      ? { tom: 'tom-alerta', icone: 'warning', txt: `${n} ${n === 1 ? 'aviso importante' : 'avisos importantes'}` }
      : { tom: 'tom-ok', icone: 'check_circle', txt: 'Tudo funcionando' };
  });

  readonly nome = computed(() => this.auth.currentUserData()?.firstName || 'Você');

  alternar(p: 'sino' | 'perfil', e: Event): void {
    e.stopPropagation();
    this.popup.update((atual) => (atual === p ? null : p));
  }

  abrirAviso(a: Aviso): void {
    this.popup.set(null);
    if (a.acao) this.router.navigate(a.acao.rota as unknown[]);
  }

  sair(): void {
    this.popup.set(null);
    this.session.signOut().subscribe({
      next: () => {
        this.notif.limpar();
        this.router.navigate(['/sign-in']);
      },
      error: () => this.toast.erro('Não foi possível sair. Tente de novo.'),
    });
  }

  @HostListener('document:click', ['$event'])
  fora(e: MouseEvent): void {
    if (this.popup() && !this.host.nativeElement.querySelector('.menu-flutuante')?.contains(e.target as Node)) {
      this.popup.set(null);
    }
  }

  @HostListener('document:keydown.escape')
  esc(): void {
    this.popup.set(null);
  }
}
