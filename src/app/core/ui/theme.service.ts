import { Injectable, computed, signal } from '@angular/core';
import { Chart } from 'chart.js';

export type TemaEscolha = 'claro' | 'escuro' | 'auto';

/** Tamanhos do texto oferecidos (escala aplicada ao font-size do <html>). */
export const TAMANHOS_TEXTO: ReadonlyArray<readonly [number, string]> = [
  [0.88, 'Pequeno'],
  [1, 'Normal'],
  [1.12, 'Grande'],
  [1.25, 'Muito grande'],
];

const CHAVE_TEMA = 'agroflow-tema';
const CHAVE_TEXTO = 'agroflow-texto';

function ler(chave: string): string | null {
  try {
    return localStorage.getItem(chave);
  } catch {
    return null;
  }
}

function gravar(chave: string, valor: string): void {
  try {
    localStorage.setItem(chave, valor);
  } catch {
    /* navegador sem storage: a preferência vale só nesta aba */
  }
}

/**
 * Preferências de aparência guardadas no navegador (não vão para o Firestore):
 * tema claro/escuro/automático e tamanho do texto. O index.html aplica as
 * mesmas chaves antes do Angular carregar, para não piscar.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly midia = window.matchMedia?.('(prefers-color-scheme: dark)');
  private readonly sistemaEscuro = signal(!!this.midia?.matches);

  readonly escolha = signal<TemaEscolha>(this.lerEscolha());
  readonly efetivo = computed(() => {
    const e = this.escolha();
    return e === 'auto' ? (this.sistemaEscuro() ? 'escuro' : 'claro') : e;
  });

  readonly escala = signal<number>(this.lerEscala());
  readonly indiceTexto = computed(() => TAMANHOS_TEXTO.findIndex((t) => t[0] === this.escala()));
  readonly nomeTexto = computed(() => (TAMANHOS_TEXTO.find((t) => t[0] === this.escala()) ?? [1, 'Normal'])[1]);

  constructor() {
    this.midia?.addEventListener?.('change', (e) => {
      this.sistemaEscuro.set(e.matches);
      this.aplicar();
    });
    this.aplicar();
  }

  definirTema(v: TemaEscolha): void {
    this.escolha.set(v);
    gravar(CHAVE_TEMA, v);
    this.aplicar();
  }

  alternarTema(): void {
    this.definirTema(this.efetivo() === 'escuro' ? 'claro' : 'escuro');
  }

  definirTexto(v: number): void {
    this.escala.set(v);
    gravar(CHAVE_TEXTO, String(v));
    this.aplicar();
    // mapas e gráficos se reajustam ao novo tamanho
    setTimeout(() => window.dispatchEvent(new Event('resize')), 60);
  }

  passoTexto(d: number): void {
    const i = Math.min(TAMANHOS_TEXTO.length - 1, Math.max(0, this.indiceTexto() + d));
    this.definirTexto(TAMANHOS_TEXTO[i][0]);
  }

  private aplicar(): void {
    const html = document.documentElement;
    html.dataset['tema'] = this.efetivo();
    html.style.setProperty('--escala-texto', String(this.escala()));
    // gráficos novos seguem o tema e o tamanho do texto
    const cs = getComputedStyle(html);
    Chart.defaults.font.family = 'Inter, system-ui, sans-serif';
    Chart.defaults.font.size = Math.round(13 * this.escala());
    Chart.defaults.color = cs.getPropertyValue('--color-text-soft').trim() || '#4c5b63';
    Chart.defaults.borderColor = cs.getPropertyValue('--color-border').trim() || 'rgba(0,0,0,0.1)';
  }

  private lerEscolha(): TemaEscolha {
    const v = ler(CHAVE_TEMA);
    return v === 'claro' || v === 'escuro' || v === 'auto' ? v : 'auto';
  }

  private lerEscala(): number {
    const v = Number(ler(CHAVE_TEXTO));
    return TAMANHOS_TEXTO.some((t) => t[0] === v) ? v : 1;
  }
}
