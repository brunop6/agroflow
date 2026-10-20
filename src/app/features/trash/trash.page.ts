import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject } from '@angular/core';
import { ConfirmService } from '../../core/ui/confirm.service';
import { ToastService } from '../../core/ui/toast.service';
import { haQuanto } from '../../core/ui/paginas';
import { DIAS_LIXEIRA, ICONE_TIPO, ItemLixeira, TrashService, diasRestantes } from '../../core/trash/trash.service';

/** Lixeira: restaurar ou excluir para sempre (com confirmação digitada). */
@Component({
  selector: 'app-trash-page',
  imports: [DatePipe],
  templateUrl: './trash.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrashPage implements OnInit {
  readonly trash = inject(TrashService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);

  readonly icone = ICONE_TIPO;
  readonly haQuanto = haQuanto;
  readonly dias = DIAS_LIXEIRA;
  readonly restantes = diasRestantes;

  ngOnInit(): void {
    this.trash.carregar().catch((e) => {
      console.error('Erro ao carregar a lixeira:', e);
      this.toast.erro('Não foi possível abrir a lixeira agora.');
    });
  }

  async restaurar(x: ItemLixeira): Promise<void> {
    try {
      await this.trash.restaurar(x.tipo, x.id, x.plantationId);
      this.toast.mostrar(`"${x.nome}" foi restaurado.`, async () => {
        await this.trash.mover(x.tipo, x.id, x.plantationId);
        this.toast.mostrar(`"${x.nome}" voltou para a lixeira.`);
      });
    } catch (e) {
      console.error(e);
      this.toast.erro(`Não foi possível restaurar "${x.nome}".`);
    }
  }

  async apagar(x: ItemLixeira): Promise<void> {
    const ok = await this.confirm.perguntar({
      titulo: 'Excluir para sempre?',
      icone: 'delete_forever',
      perigo: true,
      botao: 'Excluir para sempre',
      exigirTexto: 'EXCLUIR',
      texto: '{nome} vai ser apagado de vez.',
      nome: x.nome,
      consequencias: [
        ...(x.tipo === 'lavoura' ? [{ icone: 'shower', texto: 'Os sistemas de irrigação desta lavoura também são apagados.' }] : []),
        { icone: 'warning', destaque: 'Isto não pode ser desfeito.', texto: '' },
      ],
    });
    if (!ok) return;
    try {
      await this.trash.excluirDeVez(x);
      this.toast.mostrar(`"${x.nome}" foi apagado para sempre.`);
    } catch (e) {
      console.error(e);
      this.toast.erro(`Não foi possível apagar "${x.nome}".`);
    }
  }

  async esvaziar(): Promise<void> {
    const n = this.trash.itens().length;
    const ok = await this.confirm.perguntar({
      titulo: 'Esvaziar a lixeira?',
      icone: 'delete_forever',
      perigo: true,
      botao: 'Esvaziar lixeira',
      exigirTexto: 'ESVAZIAR',
      texto: `Os ${n} itens da lixeira vão ser apagados de vez.`,
      consequencias: [{ icone: 'warning', destaque: 'Isto não pode ser desfeito.', texto: '' }],
    });
    if (!ok) return;
    try {
      await this.trash.esvaziar();
      this.toast.mostrar('Lixeira esvaziada.');
    } catch (e) {
      console.error(e);
      this.toast.erro('Alguns itens não puderam ser apagados.');
    }
  }
}
