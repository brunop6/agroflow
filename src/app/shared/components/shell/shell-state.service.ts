import { Injectable, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { paginaDaUrl } from '../../../core/ui/paginas';

const CHAVE_RECOLHIDA = 'agroflow-menu-recolhido';

/** Estado da casca: tela atual, menu lateral (recolhido no PC / aberto no celular). */
@Injectable({ providedIn: 'root' })
export class ShellStateService {
  private readonly router = inject(Router);

  readonly url = signal(this.router.url);
  readonly pagina = computed(() => paginaDaUrl(this.url()));
  readonly menuAberto = signal(false);
  readonly recolhida = signal(this.lerRecolhida());

  constructor() {
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe((e) => {
      this.url.set((e as NavigationEnd).urlAfterRedirects);
      this.menuAberto.set(false);
    });
  }

  alternarRecolhida(): void {
    this.recolhida.update((v) => !v);
    try {
      localStorage.setItem(CHAVE_RECOLHIDA, this.recolhida() ? '1' : '');
    } catch {
      /* sem storage: vale só nesta aba */
    }
    // mapas e gráficos se reajustam à nova largura depois da animação
    setTimeout(() => window.dispatchEvent(new Event('resize')), 230);
  }

  private lerRecolhida(): boolean {
    try {
      return !!localStorage.getItem(CHAVE_RECOLHIDA);
    } catch {
      return false;
    }
  }
}
