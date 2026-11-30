import {
    AfterViewChecked,
    ChangeDetectionStrategy,
    Component,
    ElementRef,
    OnDestroy,
    ViewChild,
    computed,
    inject,
    signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { NotificationsService } from '../../../core/notifications/notifications.service';
import { ConfirmService } from '../../../core/ui/confirm.service';
import { AssistantLink } from './assistant.model';
import { AssistantService } from './assistant.service';

// A Web Speech API (reconhecimento de fala) não tem tipos oficiais estáveis
// no TypeScript/DOM lib -- declaração mínima só do que usamos.
interface SpeechRecognitionLike {
    lang: string;
    continuous: boolean;
    interimResults: boolean;
    onresult: ((event: any) => void) | null;
    onerror: ((event: any) => void) | null;
    onend: (() => void) | null;
    start(): void;
    stop(): void;
}

/** Poucas e curtas: no painel normal ficam numa linha só, sem empurrar a caixa de escrever. */
const SUGESTOES = ['Quanto regar hoje?', 'Sensor com problema?', 'Recuperar algo apagado', 'Falar com uma pessoa'];

/**
 * Assistente em painel lateral: os avisos urgentes aparecem ANTES da conversa,
 * as respostas trazem botões que abrem a tela certa, e a conversa continua
 * quando a pessoa troca de tela.
 */
@Component({
    selector: 'app-assistant-widget',
    standalone: true,
    imports: [FormsModule],
    templateUrl: './assistant-widget.component.html',
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AssistantWidgetComponent implements AfterViewChecked, OnDestroy {
    readonly assistant = inject(AssistantService);
    readonly notif = inject(NotificationsService);
    private readonly router = inject(Router);
    private readonly confirm = inject(ConfirmService);

    @ViewChild('scrollArea') private scrollArea?: ElementRef<HTMLDivElement>;
    @ViewChild('entrada') private entrada?: ElementRef<HTMLTextAreaElement>;

    readonly sugestoes = SUGESTOES;
    draft = '';
    readonly expandido = signal(false);
    readonly alertaDispensado = signal(false);
    readonly micSupported = signal(false);
    readonly isListening = signal(false);

    /** chuva forte primeiro; senão, as outras urgências do dia */
    readonly chuva = computed(() => this.notif.urgentes().find((a) => a.id.startsWith('chuva-')) ?? null);
    readonly urgentes = computed(() => this.notif.urgentes().filter((a) => !a.id.startsWith('chuva-')));
    readonly temAviso = computed(() => this.notif.urgentes().length > 0);

    private recognition: SpeechRecognitionLike | null = null;
    private shouldScroll = false;

    constructor() {
        const SpeechRecognitionCtor: any =
            (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;
        if (SpeechRecognitionCtor) {
            this.micSupported.set(true);
            this.recognition = new SpeechRecognitionCtor();
            this.recognition!.lang = 'pt-BR';
            this.recognition!.continuous = false;
            this.recognition!.interimResults = false;
            this.recognition!.onresult = (event: any) => {
                const texto = event.results?.[0]?.[0]?.transcript ?? '';
                if (texto) this.draft = (this.draft ? this.draft + ' ' : '') + texto;
            };
            this.recognition!.onerror = () => this.isListening.set(false);
            this.recognition!.onend = () => this.isListening.set(false);
        }
    }

    ngAfterViewChecked(): void {
        if (this.shouldScroll && this.scrollArea) {
            const el = this.scrollArea.nativeElement;
            el.scrollTop = el.scrollHeight;
            this.shouldScroll = false;
        }
    }

    ngOnDestroy(): void {
        this.recognition?.stop();
    }

    abrir(): void {
        this.assistant.open();
        this.shouldScroll = true;
        setTimeout(() => this.entrada?.nativeElement.focus(), 230);
    }

    fechar(): void {
        this.assistant.close();
    }

    async conversaNova(): Promise<void> {
        if (!this.assistant.temConversa) return;
        const ok = await this.confirm.perguntar({
            titulo: 'Começar uma conversa nova?',
            icone: 'add_comment',
            botao: 'Começar de novo',
            texto: 'As mensagens desta conversa serão apagadas.',
        });
        if (ok) this.assistant.limpar();
    }

    /** Abre uma tela sugerida; no celular o painel fecha para mostrar a tela. */
    ir(rota: string | unknown[]): void {
        if (innerWidth < 1000) this.fechar();
        if (typeof rota === 'string') this.router.navigateByUrl(rota);
        else this.router.navigate(rota);
    }

    abrirLink(link: AssistantLink): void {
        this.ir(link.path);
    }

    toggleMic(): void {
        if (!this.recognition) return;
        if (this.isListening()) {
            this.recognition.stop();
            this.isListening.set(false);
        } else {
            try {
                this.recognition.start();
                this.isListening.set(true);
            } catch {
                this.isListening.set(false);
            }
        }
    }

    async enviar(texto: string): Promise<void> {
        if (!texto.trim()) return;
        this.draft = '';
        this.ajustarAltura();
        this.shouldScroll = true;
        await this.assistant.send(texto);
        this.shouldScroll = true;
        setTimeout(() => this.entrada?.nativeElement.focus(), 50);
    }

    submit(): void {
        this.enviar(this.draft);
    }

    onKeydown(event: KeyboardEvent): void {
        if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            this.submit();
        }
    }

    /** No computador, a rodinha do mouse rola a linha de sugestões para o lado. */
    rolarSugestoes(e: WheelEvent): void {
        const el = e.currentTarget as HTMLElement;
        if (el.scrollWidth <= el.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
        el.scrollLeft += e.deltaY;
        e.preventDefault();
    }

    ajustarAltura(): void {
        const ta = this.entrada?.nativeElement;
        if (!ta) return;
        ta.style.height = 'auto';
        ta.style.height = `${Math.min(ta.scrollHeight, 112)}px`;
    }
}
