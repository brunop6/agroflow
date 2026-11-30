import { ChangeDetectionStrategy, Component, ElementRef, HostListener, effect, inject, signal, viewChild } from '@angular/core';
import { ConfirmService, normalizar } from '../../../core/ui/confirm.service';

/**
 * Janela "Tem certeza?" (substitui o confirm() do navegador). Mostra as
 * consequências e, nas ações sem volta, pede para digitar uma palavra.
 */
@Component({
  selector: 'app-confirm-dialog',
  template: `
    @if (confirm.atual(); as c) {
      <div class="modal-fundo" (mousedown)="fundo($event)">
        <section class="modal" [class.perigo]="c.perigo" role="dialog" aria-modal="true" aria-labelledby="conf-titulo">
          <header class="modal-topo">
            <span class="ic" aria-hidden="true">{{ c.icone || 'help' }}</span>
            <h2 id="conf-titulo">{{ c.titulo }}</h2>
            <button class="btn btn-icone" type="button" aria-label="Fechar" (click)="c.responder(false)">
              <span class="ic" aria-hidden="true">close</span>
            </button>
          </header>
          <div class="modal-corpo">
            <p>
              @for (parte of partes(c.texto); track $index) {
                @if (parte === '{nome}') { <b>{{ c.nome }}</b> } @else { {{ parte }} }
              }
            </p>
            @if (c.consequencias?.length) {
              <div class="consequencias">
                @for (q of c.consequencias; track $index) {
                  <div>
                    <span class="ic" aria-hidden="true">{{ q.icone || 'info' }}</span>
                    <span>@if (q.destaque) { <b>{{ q.destaque }}</b> } {{ q.texto }}</span>
                  </div>
                }
              </div>
            }
            @if (c.exigirTexto) {
              <div class="campo">
                <label for="conf-txt">Para confirmar, digite <b>{{ c.exigirTexto }}</b>:</label>
                <input #campo id="conf-txt" autocomplete="off" (input)="digitado.set(campo.value)" />
              </div>
            }
          </div>
          <footer class="modal-rodape">
            <button class="btn btn-texto" type="button" (click)="c.responder(false)">Cancelar</button>
            <button #ok class="btn" [class.btn-perigo]="c.perigo" [class.btn-primario]="!c.perigo" type="button"
              [disabled]="!!c.exigirTexto && !confere(c.exigirTexto)" (click)="c.responder(true)">
              {{ c.botao || 'Confirmar' }}
            </button>
          </footer>
        </section>
      </div>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConfirmDialogComponent {
  readonly confirm = inject(ConfirmService);
  readonly digitado = signal('');
  private readonly campo = viewChild<ElementRef<HTMLInputElement>>('campo');
  private readonly ok = viewChild<ElementRef<HTMLButtonElement>>('ok');

  constructor() {
    effect(() => {
      const c = this.confirm.atual();
      this.digitado.set('');
      if (!c) return;
      // foco: no campo de digitar (se houver) ou no botão de confirmar
      setTimeout(() => (this.campo()?.nativeElement ?? this.ok()?.nativeElement)?.focus(), 60);
    });
  }

  partes(texto: string): string[] {
    return texto.split(/(\{nome\})/).filter(Boolean);
  }

  confere(palavra: string): boolean {
    return normalizar(this.digitado()) === normalizar(palavra);
  }

  fundo(e: MouseEvent): void {
    if (e.target === e.currentTarget) this.confirm.atual()?.responder(false);
  }

  @HostListener('document:keydown.escape')
  esc(): void {
    this.confirm.atual()?.responder(false);
  }
}
