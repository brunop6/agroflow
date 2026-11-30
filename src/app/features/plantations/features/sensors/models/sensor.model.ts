import { GeoPoint } from '../../../models/plantation.model';

export type SensorType = 'central' | 'periferico';

export interface Sensor {
    id: string;
    name: string;
    macAddress: string; // Endereço MAC ou ID LoRaWAN (ESP32)
    type: SensorType;
    plantationId: string | null; // Vínculo com a área de plantio (null para centrais)
    parentCentralId: string | null; // Se for periférico, ID da central (null para centrais)
    position: GeoPoint[]; // Coordenadas do sensor (apenas para periféricos)
    isActive: boolean;
    userId: string;
    lastInteraction: Date;
    /** Última umidade recebida (0-100), gravada pela Cloud Function onSensorDataCreated. */
    lastPercentage?: number | null;
    /** Hora da última leitura de umidade. */
    lastReadingAt?: Date | null;
    createdAt: Date;
    updatedAt: Date;
}

/** Sem contato há mais que isto = "sem sinal" (mesmo critério dos avisos). */
export const HORAS_SEM_SINAL = 6;

export interface StatusSensor {
    tom: 'ok' | 'perigo' | 'neutro';
    icone: string;
    txt: string;
}

/** Situação do sensor em texto claro (ícone + texto, nunca só cor). */
export function statusSensor(s: Sensor): StatusSensor {
    if (!s.isActive) return { tom: 'neutro', icone: 'power_settings_new', txt: 'Desligado' };
    if (Date.now() - s.lastInteraction.getTime() > HORAS_SEM_SINAL * 3600 * 1000)
        return { tom: 'perigo', icone: 'signal_disconnected', txt: 'Sem sinal' };
    return { tom: 'ok', icone: s.type === 'central' ? 'cell_tower' : 'check_circle', txt: 'Funcionando' };
}

export interface SensorInput {
    name: string;
    macAddress: string;
    type: SensorType;
    plantationId: string | null;
    parentCentralId: string | null;
    position: GeoPoint[];
    isActive: boolean;
    userId: string | null;
    lastInteraction: Date;
}