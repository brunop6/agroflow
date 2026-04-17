/**
 * Tipos de irrigação suportados pelo sistema
 * @see https://www.infoteca.cnptia.embrapa.br/infoteca/bitstream/doc/967585/1/Doc206DrEugenio.pdf
 */
export const IRRIGATION_TYPES = [
  'Bacias em nível',
  'Sulcos',
  'Pulso (Surge flow)',
  'Faixas',
  'Sulcos corrugados',
  'Linear move',
  'Pivô central de baixa pressão',
  'Aspersão fixa',
  'Pivô central de alta pressão',
  'Aspersão portátil',
  'Alto propulsão',
  'Gotejamento superficial',
  'Gotejamento enterrado',
  'Microaspersão',
  'Chuva',
  'Chuva intensa',
] as const;

export type IrrigationType = (typeof IRRIGATION_TYPES)[number];

/**
 * Define a faixa de eficiência de um sistema de irrigação [mínima, máxima]
 */
export interface EfficiencyRange {
  /** Eficiência mínima em percentual */
  min: number;
  /** Eficiência máxima em percentual */
  max: number;
}

/**
 * Mapa de eficiências para cada tipo de irrigação
 */
export type IrrigationEfficiencies = Record<IrrigationType, EfficiencyRange>;

/**
 * Configuração de irrigação para uma cultura
 */
export interface IrrigationConfig {
  /** Eficiência do sistema de irrigação (%) */
  irrigationEfficiencyPercent: number;
  /** Tipo de sistema de irrigação */
  irrigationType: IrrigationType;
  /** Coeficiente de cultura base (tabelado) */
  baseKc: number;
  /** Altura máxima da cultura (m) */
  maxHeight: number;
  /** Umidade máxima do solo (%) */
  maxMoisture: number;
  /** Umidade mínima do solo (%) */
  minMoisture: number;
  /** Timestamp de criação (opcional, usado para persistência) */
  createdAt?: Date;
  /** Timestamp de atualização (opcional, usado para persistência) */
  updatedAt?: Date;
}

/**
 * Dados calculados de irrigação para um período
 */
export interface IrrigationData {
  /** Coeficiente de cultura ajustado */
  adjustedKc: number;
  /** Evapotranspiração de referência (mm/dia) */
  ETo: number;
  /** Chuva efetiva (mm) */
  effectiveRain: number;
  /** Necessidade final de irrigação (mm) */
  finalIrrigation: number;
  /** Necessidade total de irrigação (mm) */
  totalIrrigation: number;
}

/**
 * Estado do sistema de irrigação
 */
export interface IrrigationInterface {
  /** Status do sistema */
  status: 'empty' | 'ready';
  /** Configuração atual de irrigação */
  config: IrrigationConfig;
  /** Histórico de dados calculados */
  data: IrrigationData[];
}
