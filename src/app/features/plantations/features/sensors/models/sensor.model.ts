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
    createdAt: Date;
    updatedAt: Date;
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