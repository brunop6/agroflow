import { Injectable, inject, signal } from '@angular/core';
import { Auth } from '@angular/fire/auth';
import {
  DocumentReference,
  Firestore,
  Timestamp,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDocs,
  query,
  updateDoc,
  where,
} from '@angular/fire/firestore';

export type TipoLixeira = 'lavoura' | 'irrigacao' | 'sensor' | 'medidor';

export interface ItemLixeira {
  tipo: TipoLixeira;
  id: string;
  /** só para irrigação: a lavoura dona do sistema */
  plantationId?: string;
  nome: string;
  detalhe: string;
  excluidoEm: Date;
  /** quando ele sai da lixeira e é apagado de vez (excluidoEm + DIAS_LIXEIRA) */
  apagaEm: Date;
}

/** Quantos dias um item fica na lixeira antes de ser apagado de vez (mesmo valor da Cloud Function purgeTrash). */
export const DIAS_LIXEIRA = 30;
const MS_DIA = 24 * 3600 * 1000;

/** Dias inteiros que ainda faltam para o item ser apagado (0 = hoje). */
export function diasRestantes(item: ItemLixeira): number {
  return Math.max(0, Math.ceil((item.apagaEm.getTime() - Date.now()) / MS_DIA));
}

export const ROTULO_TIPO: Record<TipoLixeira, string> = {
  lavoura: 'a lavoura',
  irrigacao: 'o sistema de irrigação',
  sensor: 'o sensor',
  medidor: 'o medidor de água',
};

export const ICONE_TIPO: Record<TipoLixeira, string> = {
  lavoura: 'grass',
  irrigacao: 'shower',
  sensor: 'sensors',
  medidor: 'water_drop',
};

/** O documento está na lixeira? (campo `deletedAt` presente) */
export const naLixeira = (data: Record<string, unknown> | undefined | null): boolean => !!data?.['deletedAt'];

/**
 * Exclusão reversível. "Excluir" só marca `deletedAt` no documento (as telas
 * deixam de mostrá-lo); "Restaurar" remove a marca; "Excluir para sempre"
 * apaga de verdade. Uma lavoura na lixeira leva junto os sistemas de
 * irrigação dela (que ficam embaixo dela no Firestore) e eles voltam juntos.
 * Depois de DIAS_LIXEIRA dias o item é apagado de vez: a Cloud Function
 * purgeTrash faz isso todo dia, e a tela também apaga os vencidos ao carregar.
 */
@Injectable({ providedIn: 'root' })
export class TrashService {
  private readonly firestore = inject(Firestore);
  private readonly auth = inject(Auth);

  readonly itens = signal<ItemLixeira[]>([]);
  readonly carregando = signal(false);
  /** muda a cada exclusão/restauração — telas e avisos recarregam ao ver a mudança */
  readonly versao = signal(0);

  private uid(): string {
    const uid = this.auth.currentUser?.uid;
    if (!uid) throw new Error('Faça login novamente.');
    return uid;
  }

  private ref(tipo: TipoLixeira, id: string, plantationId?: string): DocumentReference {
    const uid = this.uid();
    switch (tipo) {
      case 'lavoura':
        return doc(this.firestore, 'users', uid, 'plantations', id);
      case 'irrigacao':
        if (!plantationId) throw new Error('Lavoura do sistema de irrigação não informada.');
        return doc(this.firestore, 'users', uid, 'plantations', plantationId, 'irrigations', id);
      case 'sensor':
        return doc(this.firestore, 'sensor', id);
      case 'medidor':
        return doc(this.firestore, 'esp32_reader', id);
    }
  }

  async mover(tipo: TipoLixeira, id: string, plantationId?: string): Promise<void> {
    await updateDoc(this.ref(tipo, id, plantationId), { deletedAt: Timestamp.now(), updatedAt: Timestamp.now() });
    this.versao.update((v) => v + 1);
  }

  async restaurar(tipo: TipoLixeira, id: string, plantationId?: string): Promise<void> {
    await updateDoc(this.ref(tipo, id, plantationId), { deletedAt: deleteField(), updatedAt: Timestamp.now() });
    this.itens.update((l) => l.filter((x) => !(x.tipo === tipo && x.id === id)));
    this.versao.update((v) => v + 1);
  }

  async excluirDeVez(item: ItemLixeira): Promise<void> {
    if (item.tipo === 'lavoura') {
      // o Firestore não apaga subcoleções sozinho
      const uid = this.uid();
      const irr = await getDocs(collection(this.firestore, 'users', uid, 'plantations', item.id, 'irrigations'));
      await Promise.all(irr.docs.map((d) => deleteDoc(d.ref)));
    }
    await deleteDoc(this.ref(item.tipo, item.id, item.plantationId));
    this.itens.update((l) => l.filter((x) => !(x.tipo === item.tipo && x.id === item.id)));
    this.versao.update((v) => v + 1);
  }

  async esvaziar(): Promise<void> {
    for (const item of [...this.itens()]) await this.excluirDeVez(item);
  }

  /** Lê tudo que está na lixeira (lavouras, irrigações, sensores e medidores) e apaga o que já passou do prazo. */
  async carregar(): Promise<ItemLixeira[]> {
    const uid = this.uid();
    this.carregando.set(true);
    try {
      const itens: Omit<ItemLixeira, 'apagaEm'>[] = [];
      const quando = (v: unknown) => (v as Timestamp)?.toDate?.() ?? new Date();

      const lavouras = await getDocs(collection(this.firestore, 'users', uid, 'plantations'));
      const nomeLav: Record<string, string> = {};
      lavouras.docs.forEach((d) => (nomeLav[d.id] = d.data()['name'] || 'Lavoura'));

      for (const d of lavouras.docs) {
        const v = d.data();
        if (naLixeira(v)) {
          itens.push({ tipo: 'lavoura', id: d.id, nome: v['name'] || 'Lavoura', detalhe: 'Lavoura', excluidoEm: quando(v['deletedAt']) });
          continue; // os sistemas dela voltam junto com ela
        }
        const irr = await getDocs(collection(this.firestore, 'users', uid, 'plantations', d.id, 'irrigations'));
        irr.docs
          .filter((i) => naLixeira(i.data()))
          .forEach((i) =>
            itens.push({
              tipo: 'irrigacao',
              id: i.id,
              plantationId: d.id,
              nome: i.data()['irrigationType'] || 'Sistema de irrigação',
              detalhe: `Sistema de irrigação de ${nomeLav[d.id]}`,
              excluidoEm: quando(i.data()['deletedAt']),
            })
          );
      }

      const sensores = await getDocs(query(collection(this.firestore, 'sensor'), where('userId', '==', uid))).catch(() => null);
      sensores?.docs
        .filter((s) => naLixeira(s.data()))
        .forEach((s) => {
          const v = s.data();
          itens.push({
            tipo: 'sensor',
            id: s.id,
            nome: v['name'] || 'Sensor',
            detalhe: v['type'] === true ? 'Antena (central)' : 'Sensor de solo',
            excluidoEm: quando(v['deletedAt']),
          });
        });

      const medidores = await getDocs(query(collection(this.firestore, 'esp32_reader'), where('userId', '==', uid))).catch(() => null);
      medidores?.docs
        .filter((m) => naLixeira(m.data()))
        .forEach((m) => {
          const v = m.data();
          itens.push({
            tipo: 'medidor',
            id: m.id,
            nome: v['name'] || 'Medidor de água',
            detalhe: `Medidor de água · ${v['ipAddress'] || ''}`,
            excluidoEm: quando(v['deletedAt']),
          });
        });

      const todos: ItemLixeira[] = itens.map((x) => ({ ...x, apagaEm: new Date(x.excluidoEm.getTime() + DIAS_LIXEIRA * MS_DIA) }));
      const vencidos = todos.filter((x) => x.apagaEm.getTime() <= Date.now());
      const lista = todos.filter((x) => x.apagaEm.getTime() > Date.now());
      lista.sort((a, b) => b.excluidoEm.getTime() - a.excluidoEm.getTime());
      this.itens.set(lista);

      // Caso a Cloud Function ainda não tenha passado hoje: apaga os vencidos daqui mesmo
      for (const x of vencidos) {
        await this.excluirDeVez(x).catch((e) =>
          console.error(`Erro ao apagar item vencido da lixeira (${x.tipo} "${x.nome}", id ${x.id}):`, e)
        );
      }
      return lista;
    } finally {
      this.carregando.set(false);
    }
  }
}
