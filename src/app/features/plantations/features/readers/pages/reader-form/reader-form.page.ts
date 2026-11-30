// src/app/features/plantations/features/readers/pages/reader-form/reader-form.page.ts

import { CommonModule } from '@angular/common';
import {
    ChangeDetectionStrategy,
    ChangeDetectorRef,
    Component,
    OnDestroy,
    OnInit,
    inject,
    signal,
} from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Auth } from '@angular/fire/auth';
import { FirebaseApp } from '@angular/fire/app';
import { Subscription, firstValueFrom } from 'rxjs';

import { PlantationService } from '../../../../services/plantation.service';
import { PlantationIrrigationService } from '../../../irrigations/services/plantation-irrigation.service';
import { Esp32ReaderFirestoreService } from '../../services/esp32-reader-firestore.service';
import { Esp32Reader, Esp32ReaderInput, isValidIpAddress } from '../../models/esp32-reader.model';
import { ConfirmService } from '../../../../../../core/ui/confirm.service';

@Component({
    selector: 'app-reader-form',
    standalone: true,
    imports: [CommonModule, ReactiveFormsModule, RouterLink],
    templateUrl: './reader-form.page.html',
    styleUrl: './reader-form.page.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReaderFormPage implements OnInit, OnDestroy {
    private readonly fb = inject(FormBuilder);
    private readonly router = inject(Router);
    private readonly route = inject(ActivatedRoute);
    private readonly auth = inject(Auth);
    private readonly readerService = inject(Esp32ReaderFirestoreService);
    private readonly plantationService = inject(PlantationService);
    private readonly irrigationService = inject(PlantationIrrigationService);
    private readonly cdr = inject(ChangeDetectorRef);
    private readonly firebaseApp = inject(FirebaseApp);
    private readonly confirm = inject(ConfirmService);

    form!: FormGroup;
    isEditMode = signal(false);
    isLoading = signal(false);
    errorMessage = signal<string | null>(null);
    readerDocId = signal<string | null>(null);
    current = signal<Esp32Reader | null>(null);
    justCreated = signal(false);
    copied = signal<string | null>(null);

    plantations = signal<any[]>([]);
    irrigations = signal<any[]>([]);

    /** URL da Cloud Function que o firmware deve chamar (SERVER_URL). */
    readonly imageFnUrl = (() => {
        const pid = (this.firebaseApp.options as any).projectId || 'SEU-PROJETO';
        return `https://southamerica-east1-${pid}.cloudfunctions.net/receiveHidrometerImage`;
    })();

    private subs: Subscription[] = [];
    private authUnsub?: () => void;

    ngOnInit(): void {
        this.buildForm();

        // recarrega irrigações quando a plantação muda
        this.subs.push(
            this.form.get('plantationId')!.valueChanges.subscribe((pid: string) => {
                this.form.patchValue({ irrigationId: '' }, { emitEvent: false });
                this.loadIrrigations(pid);
            })
        );

        this.authUnsub = this.auth.onAuthStateChanged(async (user) => {
            if (!user) return;
            await this.loadPlantations();
            await this.initFromRoute();
            this.cdr.detectChanges();
        });
    }

    ngOnDestroy(): void {
        this.subs.forEach((s) => s.unsubscribe());
        this.authUnsub?.();
    }

    private buildForm(): void {
        this.form = this.fb.group({
            ipAddress: ['', [Validators.required]],
            name: ['', [Validators.required, Validators.minLength(3)]],
            readerId: ['', [Validators.required, Validators.pattern(/^[a-zA-Z0-9._-]{2,40}$/)]],
            macAddress: [''],
            plantationId: [''],
            irrigationId: [''],
            intervalMinutes: [60, [Validators.required, Validators.min(5), Validators.max(1440)]],
            aiServerUrl: [''],
            isActive: [true],
        });
    }

    private async loadPlantations(): Promise<void> {
        try {
            await firstValueFrom(this.plantationService.loadUserPlantations());
            this.plantations.set(this.plantationService.plantations());
        } catch (err) {
            console.error('Erro ao carregar plantações:', err);
        }
    }

    private async loadIrrigations(plantationId: string): Promise<void> {
        if (!plantationId) {
            this.irrigations.set([]);
            return;
        }
        try {
            const list = await firstValueFrom(
                this.irrigationService.loadPlantationIrrigations(plantationId)
            );
            this.irrigations.set(list ?? []);
        } catch {
            this.irrigations.set([]);
        }
        this.cdr.detectChanges();
    }

    private async initFromRoute(): Promise<void> {
        const id = this.route.snapshot.paramMap.get('readerId');
        if (!id) return;

        this.isEditMode.set(true);
        this.readerDocId.set(id);
        this.justCreated.set(this.route.snapshot.queryParamMap.get('created') === '1');
        this.form.get('ipAddress')?.disable();
        this.isLoading.set(true);

        try {
            const reader = await firstValueFrom(this.readerService.getById(id));
            if (!reader) {
                this.errorMessage.set('Leitor não encontrado.');
                return;
            }
            this.current.set(reader);
            this.form.patchValue({
                ipAddress: reader.ipAddress,
                name: reader.name,
                readerId: reader.readerId,
                macAddress: reader.macAddress,
                plantationId: reader.plantationId ?? '',
                irrigationId: reader.irrigationId ?? '',
                intervalMinutes: reader.intervalMinutes ?? 60,
                aiServerUrl: reader.aiServerUrl,
                isActive: reader.isActive,
            });
            if (reader.plantationId) await this.loadIrrigations(reader.plantationId);
            this.form.patchValue({ irrigationId: reader.irrigationId ?? '' }, { emitEvent: false });
        } catch (err) {
            console.error(err);
            this.errorMessage.set('Erro ao carregar o leitor.');
        } finally {
            this.isLoading.set(false);
            this.cdr.detectChanges();
        }
    }

    async onSubmit(): Promise<void> {
        this.errorMessage.set(null);

        if (this.form.invalid) {
            this.form.markAllAsTouched();
            this.errorMessage.set('Preencha os campos obrigatórios.');
            return;
        }

        const raw = this.form.getRawValue();
        const ip = (raw.ipAddress || '').trim();

        if (!this.isEditMode() && !isValidIpAddress(ip)) {
            this.errorMessage.set('Informe um IPv4 válido (ex.: 192.168.0.55).');
            return;
        }

        if (!this.auth.currentUser) {
            this.errorMessage.set('Usuário não autenticado. Faça login novamente.');
            return;
        }

        const input: Esp32ReaderInput = {
            ipAddress: ip,
            name: raw.name,
            readerId: raw.readerId,
            macAddress: raw.macAddress,
            plantationId: raw.plantationId || null,
            irrigationId: raw.irrigationId || null,
            intervalMinutes: Number(raw.intervalMinutes) || 60,
            aiServerUrl: raw.aiServerUrl,
            isActive: !!raw.isActive,
        };

        this.isLoading.set(true);
        try {
            if (this.isEditMode() && this.readerDocId()) {
                await firstValueFrom(this.readerService.update(this.readerDocId()!, input));
                this.router.navigate(['/plantations', 'readers']);
            } else {
                const exists = await firstValueFrom(this.readerService.existsIp(ip));
                if (exists) {
                    this.errorMessage.set('Já existe um leitor cadastrado com esse IP.');
                    this.isLoading.set(false);
                    return;
                }
                const newId = await firstValueFrom(this.readerService.create(input));
                // vai para a edição para o usuário ver/copiar a chave gerada
                this.router.navigate(['/plantations', 'readers', newId, 'edit'], {
                    queryParams: { created: 1 },
                });
            }
        } catch (err: any) {
            console.error('Erro ao salvar leitor:', err);
            let msg = 'Erro ao salvar o leitor. Tente novamente.';
            if (err?.code === 'permission-denied') msg = 'Permissão negada. Verifique seu login.';
            this.errorMessage.set(msg);
        } finally {
            this.isLoading.set(false);
        }
    }

    getFieldError(field: string): string | null {
        const c = this.form.get(field);
        if (!c || !c.errors || !c.touched) return null;
        if (c.errors['required']) return 'Campo obrigatório.';
        if (c.errors['minlength']) return `Mínimo de ${c.errors['minlength'].requiredLength} caracteres.`;
        if (c.errors['pattern']) return '2 a 40 caracteres: letras, números, ponto, hífen ou underline.';
        if (c.errors['min']) return `Valor mínimo: ${c.errors['min'].min}.`;
        if (c.errors['max']) return `Valor máximo: ${c.errors['max'].max}.`;
        return null;
    }

    async copy(what: 'key' | 'url' | 'id'): Promise<void> {
        const r = this.current();
        const text =
            what === 'key' ? r?.deviceKey ?? '' : what === 'url' ? this.imageFnUrl : r?.readerId ?? '';
        if (!text) return;
        try {
            await navigator.clipboard.writeText(text);
            this.copied.set(what);
            setTimeout(() => {
                this.copied.set(null);
                this.cdr.detectChanges();
            }, 1500);
        } catch {
            /* clipboard bloqueado: ignora */
        }
    }

    async regenerateKey(): Promise<void> {
        const id = this.readerDocId();
        if (!id) return;
        const ok = await this.confirm.perguntar({
            titulo: 'Gerar uma chave nova?',
            icone: 'key',
            perigo: true,
            botao: 'Gerar chave nova',
            texto: 'A chave atual para de funcionar na hora.',
            consequencias: [
                { icone: 'warning', texto: 'O aparelho só volta a mandar fotos depois que o técnico gravar a chave nova nele.' },
            ],
        });
        if (!ok) return;
        this.isLoading.set(true);
        try {
            const key = await firstValueFrom(this.readerService.regenerateKey(id));
            const r = this.current();
            if (r) this.current.set({ ...r, deviceKey: key });
        } catch (err) {
            console.error(err);
            this.errorMessage.set('Não foi possível regenerar a chave.');
        } finally {
            this.isLoading.set(false);
            this.cdr.detectChanges();
        }
    }

    cancel(): void {
        this.router.navigate(['/plantations', 'readers']);
    }
}
