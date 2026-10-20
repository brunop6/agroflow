import { Injectable, inject } from '@angular/core';
import { Consequencia, ConfirmService } from '../ui/confirm.service';
import { ToastService } from '../ui/toast.service';
import { DIAS_LIXEIRA, ROTULO_TIPO, TipoLixeira, TrashService } from './trash.service';

/**
 * Exclusão reversível usada em todas as telas:
 * confirma → manda para a lixeira → aviso com "Desfazer".
 */
@Injectable({ providedIn: 'root' })
export class TrashActionsService {
  private readonly trash = inject(TrashService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);

  /**
   * @returns true se o item foi para a lixeira.
   * `depois` roda depois de excluir e depois de desfazer (para a tela recarregar).
   */
  async excluir(
    tipo: TipoLixeira,
    id: string,
    nome: string,
    opts: { plantationId?: string; consequencias?: Consequencia[]; depois?: () => void } = {}
  ): Promise<boolean> {
    const ok = await this.confirm.perguntar({
      titulo: 'Mover para a lixeira?',
      icone: 'delete',
      perigo: true,
      botao: 'Mover para a lixeira',
      texto: `Você quer tirar ${ROTULO_TIPO[tipo]} {nome} do sistema?`,
      nome,
      consequencias: [
        ...(opts.consequencias ?? []),
        {
          icone: 'restore_from_trash',
          destaque: `Fica ${DIAS_LIXEIRA} dias na Lixeira:`,
          texto: 'dá para restaurar nesse prazo. Depois disso, é apagado para sempre.',
        },
      ],
    });
    if (!ok) return false;
    try {
      await this.trash.mover(tipo, id, opts.plantationId);
    } catch (e) {
      console.error('Erro ao mover para a lixeira:', e);
      this.toast.erro(`Não foi possível excluir "${nome}". Tente de novo.`);
      return false;
    }
    opts.depois?.();
    this.toast.mostrar(`"${nome}" foi para a lixeira.`, async () => {
      try {
        await this.trash.restaurar(tipo, id, opts.plantationId);
        this.toast.mostrar(`"${nome}" voltou.`);
        opts.depois?.();
      } catch {
        this.toast.erro('Não foi possível desfazer. Restaure pela Lixeira.');
      }
    });
    return true;
  }
}
