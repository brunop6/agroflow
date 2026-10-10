import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Auth } from '@angular/fire/auth';
import { Firestore, collection, getDocs, query, where } from '@angular/fire/firestore';
import { firstValueFrom } from 'rxjs';
import { PlantationService } from '../../../../services/plantation.service';
import { Sensor } from '../../models/sensor.model';
import { TrashActionsService } from '../../../../../../core/trash/trash-actions.service';
import { corLavoura, haQuanto } from '../../../../../../core/ui/paginas';

/** Sem contato há mais que isto = "sem sinal" (mesmo critério dos avisos). */
const HORAS_SEM_SINAL = 6;

export interface StatusSensor {
  tom: 'ok' | 'perigo' | 'neutro';
  icone: string;
  txt: string;
}

/** Sensores agrupados pela antena (central), com filtros e situação em texto claro. */
@Component({
  selector: 'app-sensor-list',
  standalone: true,
  imports: [RouterLink, NgTemplateOutlet],
  templateUrl: './sensor-list.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SensorListPage implements OnInit {
  private readonly firestore = inject(Firestore);
  private readonly firebaseAuth = inject(Auth);
  private readonly plantationService = inject(PlantationService);
  private readonly trash = inject(TrashActionsService);

  readonly haQuanto = haQuanto;
  readonly cor = corLavoura;

  readonly allSensors = signal<Sensor[]>([]);
  readonly isLoading = signal(false);
  readonly filtro = signal<'todos' | 'atencao'>('todos');
  readonly lavouraId = signal('');
  readonly plantations = this.plantationService.plantations;

  readonly centrais = computed(() => this.allSensors().filter((s) => s.type === 'central'));
  readonly perifericos = computed(() => this.allSensors().filter((s) => s.type === 'periferico'));
  readonly funcionando = computed(() => this.perifericos().filter((s) => this.status(s).tom === 'ok').length);
  readonly atencao = computed(() => this.perifericos().filter((s) => this.precisa(s)).length);

  readonly grupos = computed(() =>
    this.centrais().map((antena) => ({
      antena,
      total: this.perifericos().filter((p) => p.parentCentralId === antena.id).length,
      sensores: this.perifericos().filter((p) => p.parentCentralId === antena.id && this.visivel(p)),
    }))
  );
  readonly orfaos = computed(() =>
    this.perifericos().filter((p) => !this.centrais().some((c) => c.id === p.parentCentralId) && this.visivel(p))
  );

  ngOnInit(): void {
    this.firebaseAuth.onAuthStateChanged(async (user) => {
      if (!user) return;
      await firstValueFrom(this.plantationService.loadUserPlantations()).catch(() => []);
      await this.loadAllSensors(user.uid);
    });
  }

  status(s: Sensor): StatusSensor {
    if (!s.isActive) return { tom: 'neutro', icone: 'power_settings_new', txt: 'Desligado' };
    if (Date.now() - s.lastInteraction.getTime() > HORAS_SEM_SINAL * 3600 * 1000)
      return { tom: 'perigo', icone: 'signal_disconnected', txt: 'Sem sinal' };
    return { tom: 'ok', icone: s.type === 'central' ? 'cell_tower' : 'check_circle', txt: 'Funcionando' };
  }

  precisa(s: Sensor): boolean {
    return this.status(s).tom !== 'ok';
  }

  private visivel(s: Sensor): boolean {
    return (this.filtro() === 'todos' || this.precisa(s)) && (!this.lavouraId() || s.plantationId === this.lavouraId());
  }

  getPlantationName(plantationId: string | null): string | null {
    if (!plantationId) return null;
    return this.plantations().find((p) => p.id === plantationId)?.name ?? null;
  }

  /** Vai para a lixeira (dá para desfazer). */
  excluir(s: Sensor): void {
    const filhos = this.perifericos().filter((p) => p.parentCentralId === s.id).length;
    this.trash.excluir('sensor', s.id, s.name, {
      consequencias:
        s.type === 'central' && filhos
          ? [{ icone: 'warning', texto: `${filhos} sensor(es) usam esta antena e vão ficar sem mandar dados.` }]
          : [],
      depois: () => {
        const uid = this.firebaseAuth.currentUser?.uid;
        if (uid) this.loadAllSensors(uid);
      },
    });
  }

  private async loadAllSensors(userId: string): Promise<void> {
    this.isLoading.set(true);
    try {
      const snap = await getDocs(query(collection(this.firestore, 'sensor'), where('userId', '==', userId)));
      const sensors: Sensor[] = snap.docs
        .filter((doc) => !doc.data()['deletedAt'])
        .map((doc) => {
          const data = doc.data();
          return {
            id: doc.id,
            name: data['name'] || '',
            macAddress: data['macAddress'] || '',
            type: data['type'] === true ? 'central' : 'periferico',
            plantationId: data['plantationId'] || null,
            parentCentralId: data['parentCentralId'] || null,
            position: data['position'] || [],
            isActive: data['isActive'] ?? true,
            userId: data['userId'] || '',
            lastInteraction: data['lastInteraction']?.toDate() || new Date(0),
            createdAt: data['createdAt']?.toDate() || new Date(),
            updatedAt: data['updatedAt']?.toDate() || new Date(),
          } as Sensor;
        });
      this.allSensors.set(sensors.sort((a, b) => a.name.localeCompare(b.name)));
    } catch (err) {
      console.error('Erro ao carregar sensores:', err);
    } finally {
      this.isLoading.set(false);
    }
  }
}
