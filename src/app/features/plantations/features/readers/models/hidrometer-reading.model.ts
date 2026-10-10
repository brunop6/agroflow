/**
 * Uma leitura de hidrômetro gravada pelas Cloud Functions
 * (`receiveHidrometerImage` ou `receiveHidrometerReading`) na coleção
 * `hidrometer_reading`.
 */
export type HidrometerReadingSource = 'image' | 'python-server';

export interface HidrometerReading {
    id: string;
    userId: string;
    readerId: string | null;
    readerIp: string | null;
    readerMac: string | null;
    plantationId: string | null;
    irrigationId: string | null;
    /** leitura formatada, ex.: "01234,5" */
    reading: string;
    /** valor numérico da leitura (m³), ex.: 1234.5 */
    readingValue: number | null;
    digits: number[];
    /** confiança de cada dígito (0-1) */
    confidences: number[] | null;
    /** menor confiança entre os dígitos */
    confidence: number | null;
    /** true se a confiança mínima ficou abaixo do limiar */
    alert: boolean;
    /** de onde a leitura veio: função de imagem (nuvem) ou servidor Python local */
    source: HidrometerReadingSource;
    capturedAt: Date;
    createdAt: Date;
}

/** Uma leitura já com o consumo calculado em relação à leitura anterior do mesmo leitor. */
export interface HidrometerReadingWithDelta extends HidrometerReading {
    /** litros/m³ desde a leitura anterior DESTE leitor (null = 1ª leitura ou reset) */
    consumption: number | null;
    /** nome amigável do leitor (preenchido no cliente a partir do cadastro) */
    readerName: string;
}
