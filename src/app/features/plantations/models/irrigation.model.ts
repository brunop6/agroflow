import { IrrigationType } from '../../../core/irrigation/irrigation.interface';
import { GeoPoint } from './plantation.model';

/**
 * Documento de um sistema de irrigacao persistido no Firestore
 */
export interface PlantationIrrigation {
  /** ID do documento no Firestore */
  id: string;
  /** Tipo do sistema de irrigacao */
  irrigationType: IrrigationType;
  /** Poligono da area coberta pelo sistema */
  coveragePoints: GeoPoint[];
  /** Vazao em litros por hora */
  flowRate: number;
  /** Data de criacao */
  createdAt: Date;
  /** Data da ultima atualizacao */
  updatedAt: Date;
}

/**
 * Payload para criacao de sistema de irrigacao
 */
export interface CreatePlantationIrrigationInput {
  irrigationType: IrrigationType;
  coveragePoints: GeoPoint[];
  flowRate: number;
}

/**
 * Payload para atualizacao de sistema de irrigacao
 */
export interface UpdatePlantationIrrigationInput {
  irrigationType?: IrrigationType;
  coveragePoints?: GeoPoint[];
  flowRate?: number;
}
