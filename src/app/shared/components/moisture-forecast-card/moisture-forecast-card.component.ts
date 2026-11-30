import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Auth } from '@angular/fire/auth';
import { Firestore, collection, getDocs, query, where } from '@angular/fire/firestore';
import { ForecastResult, MoistureForecastService } from '../../../core/moisture';

interface SensorOption {
    id: string;
    name: string;
}

/**
 * Card de previsão de curto prazo de umidade do solo (ver
 * agroflow/functions/src/moisture/).
 */
@Component({
    selector: 'app-moisture-forecast-card',
    standalone: true,
    imports: [CommonModule, FormsModule],
    templateUrl: './moisture-forecast-card.component.html',
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MoistureForecastCardComponent implements OnInit {
    private readonly auth = inject(Auth);
    private readonly firestore = inject(Firestore);
    private readonly moistureForecastService = inject(MoistureForecastService);

    sensors = signal<SensorOption[]>([]);
    selectedSensorId = signal<string>('');
    result = signal<ForecastResult | null>(null);
    isLoading = signal(false);
    errorMessage = signal<string | null>(null);

    ngOnInit(): void {
        this.auth.onAuthStateChanged(async (user) => {
            if (!user) return;
            await this.loadSensors(user.uid);
            const first = this.sensors()[0];
            if (first) {
                this.selectedSensorId.set(first.id);
                await this.refresh();
            }
        });
    }

    private async loadSensors(uid: string): Promise<void> {
        try {
            const q = query(
                collection(this.firestore, 'sensor'),
                where('userId', '==', uid),
                where('type', '==', false)
            );
            const snap = await getDocs(q);
            this.sensors.set(
                snap.docs
                    .filter((d) => !d.data()['deletedAt'])
                    .map((d) => ({ id: d.id, name: d.data()['name'] || d.id }))
            );
        } catch (err) {
            console.error('Erro ao carregar sensores:', err);
        }
    }

    async onSensorChange(id: string): Promise<void> {
        this.selectedSensorId.set(id);
        await this.refresh();
    }

    async refresh(): Promise<void> {
        const sensorId = this.selectedSensorId();
        if (!sensorId) return;
        this.isLoading.set(true);
        this.errorMessage.set(null);
        try {
            this.result.set(await this.moistureForecastService.getForecast(sensorId));
        } catch (err) {
            console.error('Erro na previsão de umidade:', err);
            this.errorMessage.set('Não foi possível calcular a previsão agora.');
        } finally {
            this.isLoading.set(false);
        }
    }

    statusLabel(status: string): string {
        return (
            { caindo: 'Secando', subindo: 'Ficando mais úmido', estavel: 'Estável', sem_dados: 'Sem dados' } as Record<
                string,
                string
            >
        )[status] ?? status;
    }

    statusClass(status: string): string {
        if (status === 'caindo') return 'tom-alerta';
        if (status === 'subindo' || status === 'estavel') return 'tom-ok';
        return 'tom-neutro';
    }

    statusIcon(status: string): string {
        return (
            { caindo: 'trending_down', subindo: 'trending_up', estavel: 'trending_flat' } as Record<string, string>
        )[status] ?? 'help';
    }
}
