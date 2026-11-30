/**
 * Leitor ESP32-CAM de hidrômetro.
 *
 * Dois caminhos de ingestão, mesmo cadastro:
 *  - NUVEM: o ESP32-CAM posta a foto direto na Cloud Function
 *    `receiveHidrometerImage` (HTTPS). Autentica por `readerId` + `deviceKey`
 *    (o IP não serve na nuvem: a function só vê o IP público do roteador).
 *  - LOCAL: o servidor Python (agroflow_AIHidrometro/server/app.py) na mesma
 *    rede identifica o leitor pelo `ipAddress`.
 *
 * O id do documento no Firestore é o IP "sanitizado" (pontos/‘:’ viram ‘_’),
 * ex.: 192.168.0.55 -> 192_168_0_55. O IP original fica em `ipAddress`.
 */
export interface Esp32Reader {
    /** id do documento = ipAddress com '.'/':' trocados por '_' */
    id: string;
    /** IP fixo do ESP32-CAM na rede local (usado só pelo servidor Python local) */
    ipAddress: string;
    /** nome amigável (ex.: "Hidrômetro - Casa de Bombas") */
    name: string;
    /** slug enviado pelo firmware no header X-Reader-Id (identifica o leitor na nuvem) */
    readerId: string;
    /** chave secreta do dispositivo (header X-Reader-Key). Gerada aqui, gravada no firmware. */
    deviceKey: string;
    /** MAC do ESP32 (opcional, só informativo) */
    macAddress: string;
    /** área/lavoura monitorada */
    plantationId: string | null;
    /** sistema de irrigação cujo consumo este hidrômetro mede (opcional) */
    irrigationId: string | null;
    /** intervalo de captura configurado no firmware, em minutos (default 60) */
    intervalMinutes: number;
    /** URL do servidor de IA na rede local (opcional, só informativo) */
    aiServerUrl: string;
    /** se falso, o servidor de IA e a Cloud Function rejeitam esse leitor */
    isActive: boolean;
    userId: string;

    // --- telemetria preenchida pela Cloud Function (somente leitura na UI) ---
    lastReading?: string | null;
    lastReadingValue?: number | null;
    lastReadingConfidence?: number | null;
    lastReadingAt?: Date | null;
    lastConsumption?: number | null;

    createdAt: Date;
    updatedAt: Date;
}

export interface Esp32ReaderInput {
    ipAddress: string;
    name: string;
    readerId: string;
    macAddress: string;
    plantationId: string | null;
    irrigationId: string | null;
    intervalMinutes: number;
    aiServerUrl: string;
    isActive: boolean;
}

/** 192.168.0.55 -> 192_168_0_55  (id de documento Firestore) */
export function ipToDocId(ip: string): string {
    return (ip ?? '').trim().replace(/[.:]/g, '_');
}

/** chave secreta do dispositivo: 48 hex aleatórios. */
export function generateDeviceKey(): string {
    const a = new Uint8Array(24);
    crypto.getRandomValues(a);
    return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** valida IPv4 simples (aceita também hostname .local para casos raros) */
export function isValidIpAddress(value: string): boolean {
    const v = (value ?? '').trim();
    const ipv4 =
        /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;
    return ipv4.test(v);
}
