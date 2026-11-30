// src/app/features/plantations/features/readers/pages/reader-history/reader-history.page.ts

import { CommonModule } from '@angular/common';
import {
    ChangeDetectionStrategy,
    ChangeDetectorRef,
    Component,
    OnInit,
    computed,
    inject,
    signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Auth } from '@angular/fire/auth';
import { firstValueFrom } from 'rxjs';

import { LineChartComponent } from '../../../../../history/components/line-chart/line-chart.component';
import { BarChartComponent } from '../../../../../history/components/bar-chart/bar-chart.component';
import { HistoryChartModel } from '../../../../../history/models/aggregated-history.model';
import { PlantationService } from '../../../../services/plantation.service';
import { Esp32ReaderFirestoreService } from '../../services/esp32-reader-firestore.service';
import { HidrometerReadingFirestoreService } from '../../services/hidrometer-reading-firestore.service';
import { Esp32Reader } from '../../models/esp32-reader.model';
import { HidrometerReading, HidrometerReadingWithDelta } from '../../models/hidrometer-reading.model';

const CHART_COLOR = '#2a9d8f';
const CHART_FILL = 'rgba(42, 157, 143, 0.16)';

@Component({
    selector: 'app-reader-history',
    standalone: true,
    imports: [CommonModule, FormsModule, RouterLink, LineChartComponent, BarChartComponent],
    templateUrl: './reader-history.page.html',
    styleUrl: './reader-history.page.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReaderHistoryPage implements OnInit {
    private readonly auth = inject(Auth);
    private readonly route = inject(ActivatedRoute);
    private readonly readerService = inject(Esp32ReaderFirestoreService);
    private readonly readingService = inject(HidrometerReadingFirestoreService);
    private readonly plantationService = inject(PlantationService);
    private readonly cdr = inject(ChangeDetectorRef);

    readers = signal<Esp32Reader[]>([]);
    /** '' = todos os leitores */
    selectedReaderId = signal<string>('');
    /** 0 = sem limite de período ("tudo") */
    periodDays = signal<number>(30);

    isLoading = signal(false);
    errorMessage = signal<string | null>(null);
    readings = signal<HidrometerReadingWithDelta[]>([]);

    private plantationsMap = new Map<string, string>();

    readonly periodOptions = [
        { value: 7, label: 'Últimos 7 dias' },
        { value: 30, label: 'Últimos 30 dias' },
        { value: 90, label: 'Últimos 90 dias' },
        { value: 365, label: 'Último ano' },
        { value: 0, label: 'Tudo' },
    ];

    readonly selectedReader = computed(
        () => this.readers().find((r) => r.id === this.selectedReaderId()) ?? null
    );
    readonly isAllReaders = computed(() => !this.selectedReaderId());

    readonly totalReadings = computed(() => this.readings().length);
    readonly totalConsumption = computed(() =>
        this.readings().reduce((sum, r) => sum + (r.consumption && r.consumption > 0 ? r.consumption : 0), 0)
    );
    readonly avgConfidence = computed(() => {
        const withConf = this.readings().filter((r) => r.confidence != null);
        if (!withConf.length) return null;
        return withConf.reduce((sum, r) => sum + (r.confidence ?? 0), 0) / withConf.length;
    });
    readonly alertCount = computed(() => this.readings().filter((r) => r.alert).length);

    /** leitor específico -> linha do valor bruto; todos -> barras de consumo/dia */
    readonly lineChartData = computed<HistoryChartModel>(() => {
        const asc = [...this.readings()]
            .filter((r) => r.readingValue != null)
            .sort((a, b) => a.capturedAt.getTime() - b.capturedAt.getTime());
        return {
            labels: asc.map((r) => this.formatDateTime(r.capturedAt)),
            datasets: [
                {
                    label: 'Leitura do hidrômetro (m³)',
                    data: asc.map((r) => r.readingValue as number),
                    type: 'line',
                    backgroundColor: CHART_FILL,
                    borderColor: CHART_COLOR,
                    fill: true,
                    tension: 0.25,
                    pointRadius: 3,
                    pointHoverRadius: 5,
                },
            ],
        };
    });

    readonly barChartData = computed<HistoryChartModel>(() => {
        const byDay = new Map<string, number>();
        for (const r of this.readings()) {
            if (r.consumption == null || r.consumption <= 0) continue;
            const key = this.dayKey(r.capturedAt);
            byDay.set(key, (byDay.get(key) ?? 0) + r.consumption);
        }
        const days = Array.from(byDay.keys()).sort();
        return {
            labels: days.map((d) => this.formatDayLabel(d)),
            datasets: [
                {
                    label: 'Consumo total medido (m³/dia, todos os leitores)',
                    data: days.map((d) => Math.round((byDay.get(d) ?? 0) * 1000) / 1000),
                    type: 'bar',
                    backgroundColor: CHART_COLOR,
                    borderColor: CHART_COLOR,
                },
            ],
        };
    });

    ngOnInit(): void {
        const fromQuery = this.route.snapshot.queryParamMap.get('reader');
        if (fromQuery) this.selectedReaderId.set(fromQuery);

        this.auth.onAuthStateChanged(async (user) => {
            if (!user) return;
            await Promise.all([this.loadReaders(), this.loadPlantations()]);
            await this.loadReadings();
        });
    }

    private async loadReaders(): Promise<void> {
        try {
            const list = await firstValueFrom(this.readerService.getAll());
            this.readers.set((list ?? []).sort((a, b) => a.name.localeCompare(b.name)));
        } catch (err) {
            console.error('Erro ao carregar leitores:', err);
        }
    }

    private async loadPlantations(): Promise<void> {
        try {
            const list = await firstValueFrom(this.plantationService.loadUserPlantations());
            this.plantationsMap.clear();
            (list ?? []).forEach((p) => this.plantationsMap.set(p.id, p.name));
        } catch (err) {
            console.error('Erro ao carregar plantações:', err);
        }
    }

    async loadReadings(): Promise<void> {
        this.isLoading.set(true);
        this.errorMessage.set(null);
        try {
            const days = this.periodDays();
            const since = days > 0 ? new Date(Date.now() - days * 24 * 60 * 60 * 1000) : undefined;
            const readerId = this.selectedReaderId();

            const raw = readerId
                ? await firstValueFrom(this.readingService.listByReader(readerId, { since }))
                : await firstValueFrom(this.readingService.listAll({ since }));

            this.readings.set(this.withDeltasAndNames(raw));
        } catch (err) {
            console.error('Erro ao carregar leituras:', err);
            this.errorMessage.set('Não foi possível carregar o histórico de leituras.');
        } finally {
            this.isLoading.set(false);
            this.cdr.detectChanges();
        }
    }

    onReaderChange(id: string): void {
        this.selectedReaderId.set(id);
        this.loadReadings();
    }

    onPeriodChange(days: number | string): void {
        this.periodDays.set(Number(days));
        this.loadReadings();
    }

    getPlantationName(id: string | null): string {
        if (!id) return '—';
        return this.plantationsMap.get(id) ?? 'Área não encontrada';
    }

    sourceLabel(source: string): string {
        return source === 'python-server' ? 'Servidor local' : 'Nuvem (IA)';
    }

    eventLabel(event: string): string {
        return event === 'inicio_irrigacao' ? 'Início da regagem' : event === 'fim_irrigacao' ? 'Fim da regagem' : 'Rotina (1x/h)';
    }

    /** Agrupa por leitor, calcula o consumo (delta) em ordem cronológica e anexa o nome do leitor. */
    private withDeltasAndNames(raw: HidrometerReading[]): HidrometerReadingWithDelta[] {
        const nameOf = (id: string | null) =>
            this.readers().find((r) => r.id === id)?.name ?? (id ? `Leitor ${id}` : 'Sem leitor');

        const byReader = new Map<string, HidrometerReading[]>();
        for (const r of raw) {
            const key = r.readerId ?? '(sem-id)';
            if (!byReader.has(key)) byReader.set(key, []);
            byReader.get(key)!.push(r);
        }

        const withDelta = new Map<string, HidrometerReadingWithDelta>();
        for (const list of byReader.values()) {
            const asc = [...list].sort((a, b) => a.capturedAt.getTime() - b.capturedAt.getTime());
            let prevValue: number | null = null;
            for (const r of asc) {
                let consumption: number | null = null;
                if (r.readingValue != null && prevValue != null) {
                    const diff = r.readingValue - prevValue;
                    if (diff >= 0) consumption = diff;
                }
                if (r.readingValue != null) prevValue = r.readingValue;
                withDelta.set(r.id, { ...r, consumption, readerName: nameOf(r.readerId) });
            }
        }
        return raw.map((r) => withDelta.get(r.id)!);
    }

    private formatDateTime(d: Date): string {
        return `${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} ${d.toLocaleTimeString(
            'pt-BR',
            { hour: '2-digit', minute: '2-digit' }
        )}`;
    }

    private dayKey(d: Date): string {
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }

    private formatDayLabel(key: string): string {
        const [, m, day] = key.split('-');
        return `${day}/${m}`;
    }
}
