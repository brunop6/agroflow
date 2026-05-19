import { IrrigationType } from '../../../core/irrigation/irrigation.interface';
import { GeoPoint } from './plantation.model';

/**
 * Documento de um sistema de irrigação persistido no Firestore
 */
export interface PlantationIrrigation {
  /** ID do documento no Firestore */
  id: string;
  /** Tipo do sistema de irrigação */
  irrigationType: IrrigationType;
  /** Poligono da area coberta pelo sistema */
  coveragePoints: GeoPoint[];
  /** Vazao em litros por hora */
  flowRate: number;
  /** Data de criação */
  createdAt: Date;
  /** Data da ultima atualização */
  updatedAt: Date;
}

/**
 * Payload para criação de sistema de irrigação
 */
export interface CreatePlantationIrrigationInput {
  irrigationType: IrrigationType;
  coveragePoints: GeoPoint[];
  flowRate: number;
}

/**
 * Payload para atualização de sistema de irrigação
 */
export interface UpdatePlantationIrrigationInput {
  irrigationType?: IrrigationType;
  coveragePoints?: GeoPoint[];
  flowRate?: number;
}

export interface IrrigationCoveragePointMapping {
  irrigationId: string;
  irrigationType: IrrigationType;
  pointIds: string[];
}

export interface IrrigationCalculationResult {
  irrigationId: string;
  irrigationType: IrrigationType;
  flowRate: number;
  coveredAreaM2: number;
  averageRainMm: number;
  effectiveRainMm: number;
  irrigationNeedsMm: number;
  irrigationNeedsLiters: number;
  irrigationActiveMinutes: number;
  eto: number;
  adjustedKc: number;
}

export interface PlantationIrrigationTotals {
  totalCoveredAreaM2: number;
  totalIrrigationNeedsMm: number;
  totalIrrigationNeedsLiters: number;
}
