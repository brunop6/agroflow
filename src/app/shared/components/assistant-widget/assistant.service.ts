import { Injectable, inject, signal } from '@angular/core';
import { Functions, httpsCallable } from '@angular/fire/functions';
import { Auth } from '@angular/fire/auth';
import { AssistantMessage, AssistantRequest, AssistantResponse } from './assistant.model';

const BOAS_VINDAS: AssistantMessage = {
    role: 'model',
    text:
        'Olá! Pode perguntar do seu jeito, por escrito ou falando. ' +
        'Eu respondo sobre suas lavouras, sensores e água gasta, abro a tela certa para você ' +
        'e, se algo estiver com problema, chamo a equipe.',
};

/**
 * Cliente do agente de IA do AgroFlow (Cloud Function `agroflowAssistant`,
 * Genkit + Gemini). A conversa continua ao trocar de tela e fica guardada na
 * sessão do navegador (sessionStorage, por usuário) -- some ao fechar a aba
 * ou ao começar uma conversa nova.
 */
@Injectable({ providedIn: 'root' })
export class AssistantService {
    private readonly functions = inject(Functions);
    private readonly auth = inject(Auth);

    private readonly callAssistant = httpsCallable<AssistantRequest, AssistantResponse>(
        this.functions,
        'agroflowAssistant'
    );

    readonly isOpen = signal(false);
    readonly isSending = signal(false);
    readonly errorMessage = signal<string | null>(null);
    readonly messages = signal<AssistantMessage[]>([BOAS_VINDAS]);
    private donoConversa: string | null = null;

    constructor() {
        this.auth.onAuthStateChanged((u) => {
            this.donoConversa = u?.uid ?? null;
            this.messages.set(this.lerConversa());
            if (!u) this.isOpen.set(false);
        });
    }

    open(): void {
        this.isOpen.set(true);
    }

    /** Começa uma conversa nova (apaga a atual desta sessão). */
    limpar(): void {
        this.messages.set([BOAS_VINDAS]);
        this.errorMessage.set(null);
        this.salvarConversa();
    }

    get temConversa(): boolean {
        return this.messages().length > 1;
    }

    private chave(): string | null {
        return this.donoConversa ? `agroflow-conversa-${this.donoConversa}` : null;
    }

    private lerConversa(): AssistantMessage[] {
        const k = this.chave();
        if (!k) return [BOAS_VINDAS];
        try {
            const salvo = JSON.parse(sessionStorage.getItem(k) || 'null');
            return Array.isArray(salvo) && salvo.length ? salvo : [BOAS_VINDAS];
        } catch {
            return [BOAS_VINDAS];
        }
    }

    private salvarConversa(): void {
        const k = this.chave();
        if (!k) return;
        try {
            sessionStorage.setItem(k, JSON.stringify(this.messages().slice(-40)));
        } catch {
            /* sem storage: a conversa vale só enquanto a página estiver aberta */
        }
    }

    toggle(): void {
        this.isOpen.update((v) => !v);
    }

    close(): void {
        this.isOpen.set(false);
    }

    async send(text: string): Promise<void> {
        const clean = text.trim();
        if (!clean || this.isSending()) return;

        if (!this.auth.currentUser) {
            this.errorMessage.set('Faça login para conversar com o assistente.');
            return;
        }

        this.errorMessage.set(null);
        const history = this.messages()
            .filter((m) => !m.error)
            .slice(-10)
            .map((m) => ({ role: m.role, text: m.text }));

        this.messages.update((m) => [...m, { role: 'user', text: clean }]);
        this.isSending.set(true);

        try {
            const res = await this.callAssistant({ message: clean, history });
            const data = res.data;
            this.messages.update((m) => [
                ...m,
                {
                    role: 'model',
                    text: data.reply,
                    links: data.links,
                    devReportId: data.devReportId,
                    supportTicketId: data.supportTicketId,
                },
            ]);
        } catch (err: any) {
            console.error('Erro no assistente:', err);
            this.errorMessage.set(this.friendlyError(err));
            this.messages.update((m) => [
                ...m,
                {
                    role: 'model',
                    text: 'Desculpe, tive um problema para responder agora. Tente novamente em instantes.',
                    error: true,
                },
            ]);
        } finally {
            this.isSending.set(false);
            this.salvarConversa();
        }
    }

    private friendlyError(err: any): string {
        const code = err?.code as string | undefined;
        if (code?.includes('unauthenticated')) return 'Faça login para conversar com o assistente.';
        if (code?.includes('unavailable')) {
            return 'O assistente está sobrecarregado agora. Tente de novo em alguns instantes.';
        }
        if (code?.includes('resource-exhausted')) {
            return 'Muitas perguntas em pouco tempo. Aguarde um instante e tente de novo.';
        }
        return 'Não foi possível falar com o assistente agora.';
    }
}
