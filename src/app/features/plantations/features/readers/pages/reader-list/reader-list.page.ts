import {
    ChangeDetectionStrategy,
    ChangeDetectorRef,
    Component,
    OnInit,
    computed,
    inject,
    signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Auth } from '@angular/fire/auth';
import { firstValueFrom } from 'rxjs';

import { PlantationService } from '../../../../services/plantation.service';
import { Esp32ReaderFirestoreService } from '../../services/esp32-reader-firestore.service';
import { Esp32Reader } from '../../models/esp32-reader.model';
import { TrashActionsService } from '../../../../../../core/trash/trash-actions.service';
import { LIMITE_CONFIANCA } from '../../../../../../core/notifications/notifications.service';
import { haQuanto } from '../../../../../../core/ui/paginas';

@Component({
    selector: 'app-reader-list',
    standalone: true,
    imports: [CommonModule, RouterLink, ReactiveFormsModule],
    templateUrl: './reader-list.page.html',
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReaderListPage implements OnInit {
    private readonly auth = inject(Auth);
    private readonly readerService = inject(Esp32ReaderFirestoreService);
    private readonly plantationService = inject(PlantationService);
    private readonly cdr = inject(ChangeDetectorRef);
    private readonly trash = inject(TrashActionsService);

    readonly limite = LIMITE_CONFIANCA;
    readonly haQuanto = haQuanto;

    readers = signal<Esp32Reader[]>([]);
    isLoading = signal(false);
    searchControl = new FormControl('');
    private plantationsMap = new Map<string, string>();

    total = computed(() => this.readers().length);
    totalActive = computed(() => this.readers().filter((r) => r.isActive).length);

    filtered = computed(() => {
        const term = (this.searchControl.value || '').toLowerCase().trim();
        if (!term) return this.readers();
        return this.readers().filter(
            (r) =>
                r.name.toLowerCase().includes(term) ||
                r.ipAddress.toLowerCase().includes(term) ||
                r.readerId.toLowerCase().includes(term)
        );
    });

    ngOnInit(): void {
        this.searchControl.valueChanges.subscribe(() => this.cdr.detectChanges());
        this.auth.onAuthStateChanged(async (user) => {
            if (!user) return;
            await this.loadPlantations();
            await this.load();
        });
    }

    private async loadPlantations(): Promise<void> {
        try {
            const list = await firstValueFrom(this.plantationService.loadUserPlantations());
            this.plantationsMap.clear();
            (list ?? []).forEach((p) => this.plantationsMap.set(p.id, p.name));
        } catch (err) {
            console.error(err);
        }
    }

    private async load(): Promise<void> {
        this.isLoading.set(true);
        try {
            const list = await firstValueFrom(this.readerService.getAll());
            this.readers.set(
                (list ?? []).sort((a, b) => a.name.localeCompare(b.name))
            );
        } catch (err) {
            console.error('Erro ao carregar leitores:', err);
        } finally {
            this.isLoading.set(false);
            this.cdr.detectChanges();
        }
    }

    getPlantationName(id: string | null): string {
        if (!id) return 'Não vinculado';
        return this.plantationsMap.get(id) || 'Área não encontrada';
    }

    statusText(active: boolean): string {
        return active ? 'ATIVO' : 'INATIVO';
    }
    statusClass(active: boolean): string {
        return active ? 'online' : 'offline';
    }

    /** Vai para a lixeira (dá para desfazer); as leituras já recebidas ficam guardadas. */
    async remove(reader: Esp32Reader): Promise<void> {
        await this.trash.excluir('medidor', reader.id, reader.name, {
            consequencias: [
                { icone: 'history', texto: 'As leituras que ele já mandou continuam guardadas.' },
                { icone: 'block', texto: 'Enquanto estiver na lixeira, as fotos novas dele são recusadas.' },
            ],
            depois: () => this.load(),
        });
    }

    intervalo(min: number): string {
        return min >= 60 ? `${min / 60} h` : `${min} min`;
    }

    clearSearch(): void {
        this.searchControl.setValue('');
    }
}
