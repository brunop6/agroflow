import { ChangeDetectionStrategy, Component, computed, effect, input, signal } from '@angular/core';

// Cores de fundo com contraste bom para letra branca, nos dois temas.
const CORES = ['#2a9d8f', '#4a7043', '#2563b0', '#b4532a', '#8a6d1d', '#a61e4d', '#6b4fa0', '#1f7a8c'];

/** Gera a imagem de perfil padrão: um círculo colorido com a letra inicial (SVG). */
export function avatarComInicial(nome: string): string {
  const limpo = nome.trim();
  const letra = (limpo.charAt(0) || '?').toUpperCase().replace(/[<>&"']/g, '?');
  let hash = 0;
  for (const ch of limpo.toLowerCase()) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
  const cor = CORES[Math.abs(hash) % CORES.length];
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">` +
    `<rect width="100" height="100" fill="${cor}"/>` +
    `<text x="50" y="50" dy=".35em" text-anchor="middle" fill="#fff" ` +
    `font-family="system-ui,-apple-system,Segoe UI,Roboto,sans-serif" font-size="48" font-weight="700">${letra}</text>` +
    `</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/**
 * Foto de perfil do usuário. Sem foto (ou se o link da foto quebrar),
 * mostra uma imagem gerada com a inicial do nome.
 */
@Component({
  selector: 'app-user-avatar',
  template: `<img [src]="src()" [alt]="alt()" (error)="falhou.set(true)" />`,
  host: { class: 'avatar' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UserAvatarComponent {
  readonly url = input<string | null | undefined>('');
  readonly nome = input<string>('');
  readonly alt = input<string>('');

  readonly falhou = signal(false);
  readonly src = computed(() => {
    const url = this.url();
    return url && !this.falhou() ? url : avatarComInicial(this.nome());
  });

  constructor() {
    // Uma foto nova merece uma nova tentativa de carregar.
    effect(() => {
      this.url();
      this.falhou.set(false);
    });
  }
}
