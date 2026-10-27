export class ExternalServiceError extends Error {
    constructor(
        readonly source: string,
        readonly status?: number,
        readonly cause?: unknown
    ) {
        super(`${source} respondeu com falha${status ? ` (HTTP ${status})` : ""}`);
        this.name = "ExternalServiceError";
    }
}
