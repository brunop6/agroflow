import { Injectable, computed, inject, signal } from '@angular/core';
import { Auth } from '@angular/fire/auth';
import { Firestore, Timestamp, collection, getDocs, query, where } from '@angular/fire/firestore';
import { firstValueFrom } from 'rxjs';
import { WeatherService } from '../weather/weather.service';
import { DailyForecast } from '../weather/weather.interface';
import { PlantationService } from '../../features/plantations/services/plantation.service';
import { PlantationIrrigationService } from '../../features/plantations/features/irrigations/services/plantation-irrigation.service';
import { Esp32ReaderFirestoreService } from '../../features/plantations/features/readers/services/esp32-reader-firestore.service';
import { Plantation } from '../../features/plantations/models/plantation.model';
import { Esp32Reader } from '../../features/plantations/features/readers/models/esp32-reader.model';

export type Tom = 'perigo' | 'alerta' | 'info' | 'ok';

/** Um aviso do sino / uma tarefa de "O que fazer hoje". */
export interface Aviso {
  id: string;
  /** 1 = urgente, 2 = importante, 3 = lembrete */
  prioridade: 1 | 2 | 3;
  tom: Tom;
  icone: string;
  titulo: string;
  texto: string;
  acao?: { rotulo: string; rota: unknown[] };
}

export interface ClimaHoje {
  ceu: 'sol' | 'parcial' | 'nublado' | 'chuva';
  max: number;
  min: number;
  chuvaMm: number;
  vento: number;
}

export interface ResumoLavoura {
  lavoura: Plantation;
  sistemas: number;
  calculadoHoje: boolean;
  clima: ClimaHoje | null;
  sensores: number;
  sensoresSemSinal: number;
}

export interface SensorResumo {
  id: string;
  nome: string;
  central: boolean;
  ativo: boolean;
  plantationId: string | null;
  ultimoContato: Date | null;
  semSinal: boolean;
}

/** Sem contato há mais que isto = "sem sinal". */
const HORAS_SEM_SINAL = 6;
/** Chuva prevista a partir disto (mm no dia) = alerta de chuva forte. */
const CHUVA_FORTE_MM = 15;
/** Leitura do hidrômetro abaixo disto = "duvidosa". */
export const LIMITE_CONFIANCA = 0.7;
const CLIMA_VALIDADE_MS = 30 * 60 * 1000;

/**
 * Junta tudo que pede atenção: sensores sem sinal, medidores com leitura
 * duvidosa ou parados, lavouras sem sistema de irrigação, irrigação de hoje
 * ainda não calculada e chuva forte prevista. Alimenta o sino da barra de
 * cima, o "O que fazer hoje" do Início, os contadores do menu e o alerta do
 * assistente.
 */
@Injectable({ providedIn: 'root' })
export class NotificationsService {
  private readonly auth = inject(Auth);
  private readonly firestore = inject(Firestore);
  private readonly weather = inject(WeatherService);
  private readonly plantationService = inject(PlantationService);
  private readonly irrigationService = inject(PlantationIrrigationService);
  private readonly readerService = inject(Esp32ReaderFirestoreService);

  readonly avisos = signal<Aviso[]>([]);
  readonly lavouras = signal<ResumoLavoura[]>([]);
  readonly sensores = signal<SensorResumo[]>([]);
  readonly medidores = signal<Esp32Reader[]>([]);
  readonly carregando = signal(false);
  readonly carregado = signal(false);

  readonly urgentes = computed(() => this.avisos().filter((a) => a.prioridade === 1));
  /** o que aparece no sino (sem os lembretes) */
  readonly avisosSino = computed(() => this.avisos().filter((a) => a.prioridade <= 2));
  readonly contadores = computed(() => ({
    inicio: this.urgentes().length,
    sensores: this.sensores().filter((s) => s.semSinal).length,
    agua: this.medidores().filter((m) => (m.lastReadingConfidence ?? 1) < LIMITE_CONFIANCA).length,
  }));

  private climaCache = new Map<string, { em: number; clima: ClimaHoje | null; chuvaAmanha: number }>();
  private emAndamento: Promise<void> | null = null;

  /** Recarrega tudo. Chamadas simultâneas reaproveitam a mesma carga. */
  carregar(): Promise<void> {
    if (!this.auth.currentUser) return Promise.resolve();
    this.emAndamento ??= this.carregarAgora().finally(() => (this.emAndamento = null));
    return this.emAndamento;
  }

  limpar(): void {
    this.avisos.set([]);
    this.lavouras.set([]);
    this.sensores.set([]);
    this.medidores.set([]);
    this.carregado.set(false);
    this.climaCache.clear();
  }

  private async carregarAgora(): Promise<void> {
    const uid = this.auth.currentUser?.uid;
    if (!uid) return;
    this.carregando.set(true);
    try {
      const [lavouras, sensores, medidores, calculadasHoje] = await Promise.all([
        firstValueFrom(this.plantationService.loadUserPlantations()).catch(() => [] as Plantation[]),
        this.lerSensores(uid),
        firstValueFrom(this.readerService.getAll()).catch(() => [] as Esp32Reader[]),
        this.lavourasCalculadasHoje(uid),
      ]);

      const resumos = await Promise.all(
        lavouras.map(async (l): Promise<ResumoLavoura & { chuvaAmanha: number }> => {
          const [sistemas, clima] = await Promise.all([
            firstValueFrom(this.irrigationService.loadPlantationIrrigations(l.id)).then((s) => s.length).catch(() => 0),
            this.climaDaLavoura(l),
          ]);
          const sens = sensores.filter((s) => !s.central && s.plantationId === l.id);
          return {
            lavoura: l,
            sistemas,
            calculadoHoje: calculadasHoje.has(l.id),
            clima: clima.clima,
            chuvaAmanha: clima.chuvaAmanha,
            sensores: sens.length,
            sensoresSemSinal: sens.filter((s) => s.semSinal).length,
          };
        })
      );

      this.lavouras.set(resumos);
      this.sensores.set(sensores);
      this.medidores.set(medidores);
      this.avisos.set(this.montarAvisos(resumos, sensores, medidores));
      this.carregado.set(true);
    } finally {
      this.carregando.set(false);
    }
  }

  private montarAvisos(
    lavouras: Array<ResumoLavoura & { chuvaAmanha: number }>,
    sensores: SensorResumo[],
    medidores: Esp32Reader[]
  ): Aviso[] {
    const avisos: Aviso[] = [];

    for (const r of lavouras) {
      const l = r.lavoura;
      const chuva = Math.max(r.clima?.chuvaMm ?? 0, r.chuvaAmanha);
      if (chuva >= CHUVA_FORTE_MM) {
        const quando = (r.clima?.chuvaMm ?? 0) >= CHUVA_FORTE_MM ? 'hoje' : 'amanhã';
        avisos.push({
          id: `chuva-${l.id}`,
          prioridade: 1,
          tom: 'perigo',
          icone: 'thunderstorm',
          titulo: `Chuva forte prevista ${quando} em ${l.name}`,
          texto: `Cerca de ${Math.round(chuva)} mm. Confira se vale ligar a irrigação — o cálculo de hoje já desconta a chuva.`,
          acao: { rotulo: 'Ver quanto regar', rota: ['/plantations', l.id, 'irrigation-control'] },
        });
      }
      if (!r.sistemas) {
        avisos.push({
          id: `sem-sistema-${l.id}`,
          prioridade: 2,
          tom: 'alerta',
          icone: 'shower',
          titulo: `${l.name} não tem sistema de irrigação`,
          texto: 'Sem ele não dá para calcular quanto regar. Cadastre o gotejamento, pivô ou aspersão.',
          acao: { rotulo: 'Cadastrar sistema', rota: ['/plantations', l.id, 'irrigations', 'create'] },
        });
      } else if (!r.calculadoHoje) {
        avisos.push({
          id: `calcular-${l.id}`,
          prioridade: 2,
          tom: 'info',
          icone: 'calculate',
          titulo: `Calcule quanto regar hoje em ${l.name}`,
          texto: 'O cálculo usa a previsão do tempo e fica salvo no histórico.',
          acao: { rotulo: 'Calcular', rota: ['/plantations', l.id, 'irrigation-control'] },
        });
      }
    }

    for (const s of sensores.filter((x) => x.semSinal)) {
      avisos.push({
        id: `sinal-${s.id}`,
        prioridade: 1,
        tom: 'perigo',
        icone: 'signal_disconnected',
        titulo: `${s.central ? 'Antena' : 'Sensor'} "${s.nome}" sem sinal`,
        texto: `Último contato ${s.ultimoContato ? this.haQuanto(s.ultimoContato) : 'nunca'}. Verifique a bateria e se ele está perto da antena.`,
        acao: { rotulo: 'Ver sensores', rota: ['/plantations/sensors'] },
      });
    }

    for (const m of medidores) {
      if ((m.lastReadingConfidence ?? 1) < LIMITE_CONFIANCA) {
        avisos.push({
          id: `duvidosa-${m.id}`,
          prioridade: 2,
          tom: 'alerta',
          icone: 'visibility',
          titulo: `Leitura duvidosa em "${m.name}"`,
          texto: 'A câmera não teve certeza do número. Confira o relógio no local e limpe o vidro se estiver sujo.',
          acao: { rotulo: 'Ver água gasta', rota: ['/plantations/readers'] },
        });
      }
      const limiteMs = Math.max(3 * (m.intervalMinutes || 60), 6 * 60) * 60 * 1000;
      if (m.isActive && (!m.lastReadingAt || Date.now() - m.lastReadingAt.getTime() > limiteMs)) {
        avisos.push({
          id: `parado-${m.id}`,
          prioridade: 2,
          tom: 'alerta',
          icone: 'no_photography',
          titulo: `Medidor "${m.name}" sem fotos`,
          texto: m.lastReadingAt
            ? `A última foto chegou ${this.haQuanto(m.lastReadingAt)}. Verifique a energia e o Wi-Fi do aparelho.`
            : 'Nenhuma foto chegou ainda. Confira se a chave secreta foi gravada no aparelho.',
          acao: { rotulo: 'Ver medidor', rota: ['/plantations/readers'] },
        });
      }
    }

    if (!lavouras.length) {
      avisos.push({
        id: 'primeira-lavoura',
        prioridade: 3,
        tom: 'info',
        icone: 'grass',
        titulo: 'Cadastre sua primeira lavoura',
        texto: 'Desenhe a área no mapa. Depois cadastre o sistema de irrigação e os sensores.',
        acao: { rotulo: 'Cadastrar lavoura', rota: ['/plantations/create'] },
      });
    }

    return avisos.sort((a, b) => a.prioridade - b.prioridade);
  }

  private async lerSensores(uid: string): Promise<SensorResumo[]> {
    try {
      const snap = await getDocs(query(collection(this.firestore, 'sensor'), where('userId', '==', uid)));
      return snap.docs
        .filter((d) => !d.data()['deletedAt'])
        .map((d) => {
          const v = d.data();
          const ultimo: Date | null = v['lastInteraction']?.toDate?.() ?? null;
          const ativo = v['isActive'] ?? true;
          return {
            id: d.id,
            nome: v['name'] || d.id,
            central: v['type'] === true,
            ativo,
            plantationId: v['plantationId'] || null,
            ultimoContato: ultimo,
            semSinal: ativo && (!ultimo || Date.now() - ultimo.getTime() > HORAS_SEM_SINAL * 3600 * 1000),
          };
        });
    } catch (e) {
      console.error('Avisos: erro ao ler sensores', e);
      return [];
    }
  }

  private async lavourasCalculadasHoje(uid: string): Promise<Set<string>> {
    const inicio = new Date();
    inicio.setHours(0, 0, 0, 0);
    try {
      const snap = await getDocs(
        query(collection(this.firestore, 'users', uid, 'history'), where('date', '>=', Timestamp.fromDate(inicio)))
      );
      return new Set(snap.docs.map((d) => d.data()['plantationId'] as string));
    } catch (e) {
      console.error('Avisos: erro ao ler histórico de hoje', e);
      return new Set();
    }
  }

  private async climaDaLavoura(l: Plantation): Promise<{ clima: ClimaHoje | null; chuvaAmanha: number }> {
    const pts = l.boundaryPoints ?? [];
    if (!pts.length) return { clima: null, chuvaAmanha: 0 };
    const cache = this.climaCache.get(l.id);
    if (cache && Date.now() - cache.em < CLIMA_VALIDADE_MS) return cache;

    const lat = pts.reduce((a, p) => a + p.lat, 0) / pts.length;
    const lon = pts.reduce((a, p) => a + p.lon, 0) / pts.length;
    const [res] = await firstValueFrom(this.weather.getWeatherDataForPoints([{ id: l.id, lat, lon }])).catch(() => [null]);
    const dias = res?.weatherData?.daily ?? [];
    const valor = { em: Date.now(), clima: dias[0] ? this.resumirDia(dias[0]) : null, chuvaAmanha: dias[1]?.rain ?? 0 };
    this.climaCache.set(l.id, valor);
    return valor;
  }

  private resumirDia(d: DailyForecast): ClimaHoje {
    const principal = d.weather?.[0]?.main ?? '';
    const ceu: ClimaHoje['ceu'] =
      (d.rain ?? 0) >= 1 || /rain|drizzle|thunder/i.test(principal)
        ? 'chuva'
        : d.clouds >= 70
          ? 'nublado'
          : d.clouds >= 25
            ? 'parcial'
            : 'sol';
    return { ceu, max: d.temp?.max ?? 0, min: d.temp?.min ?? 0, chuvaMm: d.rain ?? 0, vento: d.wind_speed ?? 0 };
  }

  private haQuanto(d: Date): string {
    const h = (Date.now() - d.getTime()) / 3600000;
    if (h < 1) return 'há menos de 1 hora';
    if (h < 24) return `há ${Math.round(h)} h`;
    const dias = Math.round(h / 24);
    return dias === 1 ? 'ontem' : `há ${dias} dias`;
  }
}
