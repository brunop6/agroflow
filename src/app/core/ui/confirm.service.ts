import { Injectable, signal } from '@angular/core';

export interface Consequencia {
  icone?: string;
  /** texto simples (sem HTML) */
  texto: string;
  /** trecho em negrito no começo do texto */
  destaque?: string;
}

export interface PedidoConfirmacao {
  titulo: string;
  /** texto principal; `nome` aparece em negrito no lugar de {nome} */
  texto: string;
  nome?: string;
  consequencias?: Consequencia[];
  botao?: string;
  icone?: string;
  perigo?: boolean;
  /** palavra que a pessoa precisa digitar (ações sem volta, como "Excluir para sempre") */
  exigirTexto?: string;
}

interface PedidoAberto extends PedidoConfirmacao {
  responder: (ok: boolean) => void;
}

/** Janela "Tem certeza?" no lugar do confirm() do navegador. */
@Injectable({ providedIn: 'root' })
export class ConfirmService {
  readonly atual = signal<PedidoAberto | null>(null);

  perguntar(pedido: PedidoConfirmacao): Promise<boolean> {
    this.atual()?.responder(false);
    return new Promise((resolve) => {
      this.atual.set({
        ...pedido,
        responder: (ok) => {
          this.atual.set(null);
          resolve(ok);
        },
      });
    });
  }
}

/** Compara textos ignorando maiúsculas e acentos (para o "digite EXCLUIR"). */
export const normalizar = (s: string): string =>
  String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim();
