import { Injectable, signal } from '@angular/core';

export interface Toast {
  id: number;
  texto: string;
  erro: boolean;
  desfazer?: () => void;
}

/**
 * Avisos rápidos no rodapé da tela. Quando há "Desfazer", o aviso fica 10 s
 * (tempo para a pessoa perceber e voltar atrás); senão, 5 s.
 */
@Injectable({ providedIn: 'root' })
export class ToastService {
  private seq = 0;
  readonly toasts = signal<Toast[]>([]);

  mostrar(texto: string, desfazer?: () => void): void {
    this.adicionar({ texto, erro: false, desfazer });
  }

  erro(texto: string): void {
    this.adicionar({ texto, erro: true });
  }

  fechar(id: number): void {
    this.toasts.update((l) => l.filter((t) => t.id !== id));
  }

  desfazer(t: Toast): void {
    this.fechar(t.id);
    t.desfazer?.();
  }

  private adicionar(t: Omit<Toast, 'id'>): void {
    const id = ++this.seq;
    this.toasts.update((l) => [...l.slice(-2), { ...t, id }]);
    setTimeout(() => this.fechar(id), t.desfazer ? 10000 : 5000);
  }
}
