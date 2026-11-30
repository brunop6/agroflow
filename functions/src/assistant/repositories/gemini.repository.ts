import * as logger from "firebase-functions/logger";
import type { GenerateResponse, ModelArgument } from "genkit";
import { ExternalServiceError } from "../../shared/errors";
import { GenkitInstance } from "../genkit";

type GenerateOptions = Exclude<Parameters<GenkitInstance["generate"]>[0] & object, string | unknown[]>;

const RETRY_DELAY_MS = 800;

export class GeminiRepository {
    constructor(
        private readonly ai: GenkitInstance,
        private readonly primaryModel: ModelArgument,
        private readonly fallbackModels: ModelArgument[]
    ) {}

    // Modelo principal com 1 nova tentativa, depois cada reserva uma vez.
    async generate(options: GenerateOptions): Promise<GenerateResponse> {
        const attempts = [this.primaryModel, this.primaryModel, ...this.fallbackModels];
        let lastErr: unknown;
        for (let i = 0; i < attempts.length; i++) {
            try {
                return await this.ai.generate({ ...options, model: attempts[i] });
            } catch (err) {
                lastErr = err;
                if (!this.isRetryable(err)) throw err;
                logger.warn(`Gemini indisponível (tentativa ${i + 1}/${attempts.length}):`, (err as any)?.message);
                if (i < attempts.length - 1) await this.sleep(RETRY_DELAY_MS * (i + 1));
            }
        }
        throw new ExternalServiceError("Gemini", undefined, lastErr);
    }

    // 503, 429 e 404 são do lado do Gemini; a Genkit às vezes só preserva o código em detail ou na mensagem.
    private isRetryable(err: any): boolean {
        const codes = [err?.code, err?.detail?.error?.code].map(Number);
        const statuses = [err?.status, err?.detail?.error?.status];
        return codes.some((c) => [429, 503, 404].includes(c)) ||
            statuses.some((s) => ["UNAVAILABLE", "RESOURCE_EXHAUSTED", "NOT_FOUND"].includes(s)) ||
            /\[(404|429|503) /.test(String(err?.message ?? ""));
    }

    private sleep(ms: number): Promise<void> {
        return new Promise((r) => setTimeout(r, ms));
    }
}
