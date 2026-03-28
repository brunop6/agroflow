import { Injectable, signal } from '@angular/core';
import {
  IrrigationInterface,
  IrrigationConfig,
  IrrigationEfficiencies,
  IrrigationType,
  EfficiencyRange,
} from './irrigation.interface';

const INITIAL_CONFIG: IrrigationConfig = {
  irrigationEfficiencyPercent: 0,
  irrigationType: 'Bacias em nível', // Tipo padrão até configuração do usuário
  baseKc: 0,
  maxHeight: 0,
  maxMoisture: 0,
  minMoisture: 0,
};

const INITIAL_STATE: IrrigationInterface = {
  status: 'empty',
  config: INITIAL_CONFIG,
  data: [],
};

@Injectable({
  providedIn: 'root',
})
export class IrrigationService {
  /** Fator de conversão de MJ/m²/dia para mm/dia */
  private readonly MJ_TO_MM = 0.408;

  private readonly irrigationData = signal<IrrigationInterface>(INITIAL_STATE);

  // Public signal accessors
  readonly irrigationState = this.irrigationData.asReadonly();

  /**
   * Mapa tipado de eficiências para cada tipo de irrigação
   * Cada tipo contém a faixa de eficiência [mínima, máxima] em percentual
   * @see https://www.infoteca.cnptia.embrapa.br/infoteca/bitstream/doc/967585/1/Doc206DrEugenio.pdf
   */
  readonly efficiencies: IrrigationEfficiencies = {
    'Bacias em nível': { min: 60, max: 80 },
    'Sulcos': { min: 60, max: 80 },
    'Pulso (Surge flow)': { min: 65, max: 80 },
    'Faixas': { min: 55, max: 75 },
    'Sulcos corrugados': { min: 40, max: 55 },
    'Linear move': { min: 75, max: 90 },
    'Pivô central de baixa pressão': { min: 75, max: 90 },
    'Aspersão fixa': { min: 70, max: 85 },
    'Pivô central de alta pressão': { min: 65, max: 80 },
    'Aspersão portátil': { min: 50, max: 75 },
    'Alto propulsão': { min: 60, max: 70 },
    'Gotejamento superficial': { min: 85, max: 95 },
    'Gotejamento enterrado': { min: 85, max: 95 },
    'Microaspersão': { min: 85, max: 90 },
    'Chuva': { min: 80, max: 90 },
    'Chuva intensa': { min: 50, max: 70 },
  };

  private isIrrigationType(value: unknown): value is IrrigationType {
    return typeof value === 'string' && value in this.efficiencies;
  }

  private getValidNumber(...values: unknown[]): number | undefined {
    for (const value of values) {
      if (typeof value === 'number' && Number.isFinite(value)) {
        return value;
      }
    }

    return undefined;
  }

  private normalizeConfig(rawConfig: unknown): IrrigationConfig | null {
    if (!rawConfig || typeof rawConfig !== 'object') {
      return null;
    }

    const config = rawConfig as Partial<IrrigationConfig>;

    return {
      irrigationEfficiencyPercent:
        this.getValidNumber(
          config.irrigationEfficiencyPercent,
          INITIAL_CONFIG.irrigationEfficiencyPercent
        ) ?? INITIAL_CONFIG.irrigationEfficiencyPercent,
      irrigationType: this.isIrrigationType(config.irrigationType)
        ? config.irrigationType
        : INITIAL_CONFIG.irrigationType,
      baseKc:
        this.getValidNumber(
          config.baseKc,
          INITIAL_CONFIG.baseKc
        ) ?? INITIAL_CONFIG.baseKc,
      maxHeight:
        this.getValidNumber(config.maxHeight, INITIAL_CONFIG.maxHeight) ??
        INITIAL_CONFIG.maxHeight,
      maxMoisture:
        this.getValidNumber(config.maxMoisture, INITIAL_CONFIG.maxMoisture) ??
        INITIAL_CONFIG.maxMoisture,
      minMoisture:
        this.getValidNumber(config.minMoisture, INITIAL_CONFIG.minMoisture) ??
        INITIAL_CONFIG.minMoisture,
    };
  }

  constructor() {
    // Tenta recuperar a configuração salva no localStorage
    const savedConfig = localStorage.getItem('irrigationConfig');
    if (savedConfig) {
      try {
        const parsedConfig = JSON.parse(savedConfig);
        const normalizedConfig = this.normalizeConfig(parsedConfig);

        if (normalizedConfig) {
          this.irrigationData.set({
            status: 'ready',
            config: normalizedConfig,
            data: [],
          });

          localStorage.setItem('irrigationConfig', JSON.stringify(normalizedConfig));
        }
      } catch {
        // Se o parsing falhar, mantém o estado inicial
      }
    }
  }

  /**
   * Atualiza a configuração de irrigação e persiste no localStorage
   * @param config Configuração parcial de irrigação a ser atualizada
   */
  updateConfig(config: Partial<IrrigationConfig>): void {
    const currentConfig = this.irrigationData().config;
    const nextConfig = this.normalizeConfig({ ...currentConfig, ...config });

    if (!nextConfig) {
      return;
    }

    this.irrigationData.update((state) => ({
      ...state,
      config: nextConfig,
      status: 'ready',
    }));

    localStorage.setItem(
      'irrigationConfig',
      JSON.stringify(this.irrigationData().config)
    );
  }

  /**
   * Atualiza o array de dados de irrigação calculados
   * @param data Array de dados de irrigação
   */
  updateData(data: any[]): void {
    this.irrigationData.update((state) => ({
      ...state,
      data,
    }));
  }

  /**
   * Limpa toda a configuração e dados de irrigação
   * Remove também a configuração salva no localStorage
   */
  clearData(): void {
    this.irrigationData.set(INITIAL_STATE);
    localStorage.removeItem('irrigationConfig');
  }

  /**
   * Calcula a evapotranspiração de referência (ETo) usando o método Hargreaves-Samani
   * 
   * Fórmula: ETo = 0.0023 * Ra * √(Tmax - Tmin) * (Tmed + 17.8) * 0.408
   *
   * @param Tmax Temperatura máxima diária (°C)
   * @param Tmin Temperatura mínima diária (°C)
   * @param Tmed Temperatura média diária (°C)
   * @param Ra Radiação extraterrestre (MJ/m²/dia)
   * @returns ETo evapotranspiração de referência (mm/dia)
   * @see https://www.infoteca.cnptia.embrapa.br/infoteca/bitstream/doc/1136374/1/COT-254-Planilha-obtencao-coeficiente-de-cultura.pdf
   */
  calculateETo(Tmax: number, Tmin: number, Tmed: number, Ra: number): number {
    return 0.0023 * Ra * Math.sqrt(Tmax - Tmin) * (Tmed + 17.8) * this.MJ_TO_MM;
  }

  /**
   * Calcula a eficiência média de um sistema de irrigação
   * @param irrigationType Tipo de irrigação
   * @param rain Chuva em mm (padrão: 0)
   * @returns Eficiência média do sistema de irrigação em percentual
   * @see https://www.infoteca.cnptia.embrapa.br/infoteca/bitstream/doc/967585/1/Doc206DrEugenio.pdf
   */
  getAverageEfficiency(irrigationType: IrrigationType, rain: number = 0): number {
    // Determina o tipo de chuva mais apropriado
    const typeToUse: IrrigationType =
      irrigationType === 'Chuva' && rain > 10 ? 'Chuva intensa' : irrigationType;

    const efficiencyRange = this.efficiencies[typeToUse];

    if (efficiencyRange) {
      return (efficiencyRange.min + efficiencyRange.max) / 2;
    }

    return 0;
  }

  /**
   * Obtém a faixa de eficiência para um tipo de irrigação
   * @param irrigationType Tipo de irrigação
   * @returns Faixa de eficiência {min, max} ou undefined se tipo inválido
   */
  getEfficiencyRange(irrigationType: IrrigationType): EfficiencyRange | undefined {
    return this.efficiencies[irrigationType];
  }

  /**
   * Calcula o coeficiente de cultura ajustado (Kc)
   * 
   * Fórmula: Kc ajustado = Kc tabelado + (0.04 * (u2 - 2) - 0.004 * (URmin - 45)) * h^0.3
   *
  * @param tabulatedKc Coeficiente de cultura tabelado
   * @param u2 Velocidade do vento a 2 metros de altura (m/s)
   * @param URmin Umidade relativa mínima (%)
   * @param h Altura da cultura (m)
   * @returns Coeficiente de cultura ajustado
   * @see https://www.infoteca.cnptia.embrapa.br/infoteca/bitstream/doc/1136374/1/COT-254-Planilha-obtencao-coeficiente-de-cultura.pdf
   */
  calculateAdjustedKc(
    tabulatedKc: number,
    u2: number,
    URmin: number,
    h: number
  ): number {
    return (
      tabulatedKc +
      (0.04 * (u2 - 2) - 0.004 * (URmin - 45)) * Math.pow(h, 0.3)
    );
  }

  /**
   * Calcula a necessidade de irrigação para uma cultura
   * 
   * Fórmula: ETc / (efficiency / 100), onde ETc = ETo * Kc
   *
   * @param ETo Evapotranspiração de referência (mm/dia)
   * @param Kc Coeficiente de cultura
   * @param efficiency Eficiência do sistema de irrigação em percentual (padrão: 85%)
   * @returns Necessidade de irrigação (mm/dia)
   */
  calculateIrrigationRequirement(
    ETo: number,
    Kc: number,
    efficiency: number = 85
  ): number {
    const ETc = ETo * Kc;
    return ETc / (efficiency / 100);
  }

  /**
   * Calcula a chuva efetiva baseada na eficiência do sistema
   * 
   * Fórmula: Chuva efetiva = Chuva * (efficiency / 100)
   *
   * @param rain Precipitação total (mm)
   * @param efficiency Eficiência do sistema em percentual
   * @returns Chuva efetiva (mm)
   */
  calculateEffectiveRain(rain: number, efficiency: number): number {
    return rain * (efficiency / 100);
  }
}
