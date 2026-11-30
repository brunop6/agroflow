import type { FieldValue, Timestamp } from "firebase-admin/firestore";

// periodico: foto de rotina; inicio/fim_irrigacao: par de fotos de uma regagem, ligado pelo X-Irrigation-Run.
export type ReadingEvent = "periodico" | "inicio_irrigacao" | "fim_irrigacao";

export type ReadingSource = "image" | "python-server";

export interface DigitRegion {
    x: number;
    y: number;
    w: number;
    h: number;
    decimal?: boolean;
}

export interface DigitLayout {
    image_size: [number, number];
    digits: DigitRegion[];
}

export interface DigitModelInfo {
    model: string;
    digits: number;
    inputSize: number;
}

export interface AiResult {
    leitura: string;
    digitos: number[];
    confiancas: number[];
    confiancaMin: number;
}

export type ReaderData = Record<string, any>;

export interface StoredDocument {
    id: string;
    data: Record<string, any>;
}

export interface WriteReadingInput {
    readingStr: string;
    digits: number[];
    confidence: number | null;
    alert: boolean;
    capturedAt: Timestamp | FieldValue;
    source: ReadingSource;
    readerIp?: string | null;
    readerMac?: string | null;
    plantationId?: string | null;
    confiancas?: number[] | null;
    event?: ReadingEvent;
    irrigationRunId?: string | null;
    centralId?: string | null;
}

export interface WriteReadingResult {
    id: string;
    readingValue: number | null;
    consumption: number | null;
}

export interface ImageIngestionInput {
    readerKey: string;
    readerId: string;
    jpeg: Buffer | undefined;
    capturedAtHeader: string | undefined;
    eventHeader: string | undefined;
    irrigationRunHeader: string | undefined;
    readerMac: string | null;
    centralId: string | null;
}

export interface ImageIngestionResult {
    event: ReadingEvent;
    irrigationLiters: number | null;
    ai: AiResult;
    alert: boolean;
    reading: WriteReadingResult;
}

export interface ReadingIngestionInput {
    readerIp: string;
    body: Record<string, any>;
}

export interface HidrometerReadingSummary {
    readerId: string | null;
    reading: string;
    readingValue: number | null;
    capturedAt: Date;
    alert: boolean;
}

export class ReaderRejectedError extends Error {
    constructor(readonly body: Record<string, unknown>) {
        super(String(body.error));
        this.name = "ReaderRejectedError";
    }
}

export class EmptyImageError extends Error {
    constructor() {
        super("corpo vazio: envie o JPEG cru com Content-Type image/jpeg");
        this.name = "EmptyImageError";
    }
}
