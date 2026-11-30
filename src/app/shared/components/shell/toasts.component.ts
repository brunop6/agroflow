import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ToastService } from '../../../core/ui/toast.service';

/** Avisos rápidos no rodapé, com "Desfazer" quando a ação permite. */
@Component({
  selector: 'app-toasts',
  template: `
    <div class="toasts" aria-live="polite">
      @for (t of toasts.toasts(); track t.id) {
        <div class="toast" [class.erro]="t.erro" [attr.role]="t.erro ? 'alert' : 'status'">
          <span class="ic" aria-hidden="true">{{ t.erro ? 'error' : 'check_circle' }}</span>
          <p>{{ t.texto }}</p>
          @if (t.desfazer) {
            <button class="btn btn-sm" type="button" (click)="toasts.desfazer(t)">
              <span class="ic" aria-hidden="true">undo</span> Desfazer
            </button>
          }
          <button class="btn btn-icone" type="button" aria-label="Fechar aviso" style="color: #fff" (click)="toasts.fechar(t.id)">
            <span class="ic" aria-hidden="true">close</span>
          </button>
        </div>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ToastsComponent {
  readonly toasts = inject(ToastService);
}
