import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { Aviso, ClimaHoje, NotificationsService } from '../../core/notifications/notifications.service';
import { corLavoura, fmtLitros, saudacao } from '../../core/ui/paginas';
import { HidrometerReadingFirestoreService } from '../plantations/features/readers/services/hidrometer-reading-firestore.service';
import { MoistureForecastCardComponent } from '../../shared/components/moisture-forecast-card/moisture-forecast-card.component';

const DIA = 86400000;

/** Início: "o que fazer hoje" primeiro, depois o resumo das lavouras. */
@Component({
  selector: 'app-dashboard-page',
  imports: [RouterLink, MoistureForecastCardComponent],
  templateUrl: './dashboard.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardPage implements OnInit {
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly leituras = inject(HidrometerReadingFirestoreService);
  readonly notif = inject(NotificationsService);

  readonly cor = corLavoura;
  readonly fmtLitros = fmtLitros;
  readonly saudacao = saudacao();
  readonly hoje = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  readonly nome = computed(() => this.auth.currentUserData()?.firstName || '');

  /** litros gastos nos últimos 7 dias (null = sem medidor / ainda carregando) */
  readonly gasto7 = signal<number | null>(null);

  readonly temUrgente = computed(() => this.notif.urgentes().length > 0);
  readonly solo = computed(() => this.notif.sensores().filter((s) => !s.central));
  readonly soloFuncionando = computed(() => this.solo().filter((s) => s.ativo && !s.semSinal).length);
  readonly calculadas = computed(() => this.notif.lavouras().filter((l) => l.calculadoHoje).length);

  readonly ICONE_CEU: Record<ClimaHoje['ceu'], string> = { sol: 'sunny', parcial: 'partly_cloudy_day', nublado: 'cloud', chuva: 'rainy' };
  readonly TXT_CEU: Record<ClimaHoje['ceu'], string> = { sol: 'Sol', parcial: 'Sol entre nuvens', nublado: 'Nublado', chuva: 'Chuva' };

  ngOnInit(): void {
    this.notif.carregar().catch(() => {});
    this.carregarAgua();
  }

  executar(a: Aviso): void {
    if (a.acao) this.router.navigate(a.acao.rota as unknown[]);
  }

  vento(v: number): string {
    return v < 2 ? 'fraco' : v < 5 ? 'moderado' : 'forte';
  }

  /** Soma, por medidor, a diferença entre leituras seguidas dos últimos 7 dias (m³ → litros). */
  private async carregarAgua(): Promise<void> {
    try {
      const desde = Date.now() - 7 * DIA;
      const lidas = await firstValueFrom(this.leituras.listAll({ since: new Date(desde - DIA), max: 1000 }));
      const porMedidor = new Map<string, typeof lidas>();
      for (const l of lidas) {
        if (l.readingValue == null) continue;
        const k = l.readerId ?? l.readerIp ?? '';
        porMedidor.set(k, [...(porMedidor.get(k) ?? []), l]);
      }
      let m3 = 0;
      for (const arr of porMedidor.values()) {
        arr.sort((a, b) => a.capturedAt.getTime() - b.capturedAt.getTime());
        for (let i = 1; i < arr.length; i++) {
          const dif = (arr[i].readingValue ?? 0) - (arr[i - 1].readingValue ?? 0);
          if (dif > 0 && arr[i].capturedAt.getTime() >= desde) m3 += dif;
        }
      }
      this.gasto7.set(porMedidor.size ? m3 * 1000 : null);
    } catch (e) {
      console.error('Erro ao somar a água gasta:', e);
    }
  }
}
