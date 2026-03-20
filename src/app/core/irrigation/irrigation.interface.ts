export interface IrrigationConfig {
  Ef: number;
  Efc: number[];
  irrigationType: string;
  Kc: number;
  maxHeight: number;
  maxMoisture: number;
  minMoisture: number;
}

export interface IrrigationData {
  adjustedKc: number;
  ETo: number;
  effectiveRain: number;
  finalIrrigation: number;
  totalIrrigation: number;
}

export interface IrrigationInterface {
  status: 'empty' | 'ready';
  config: IrrigationConfig;
  data: IrrigationData[];
}
