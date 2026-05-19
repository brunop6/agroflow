/**
 * Modelo de uma plantação (lote) no sistema Agroflow
 * Representa uma área geográfica do agricultor
 */
export interface Plantation {
  /** ID único do documento no Firestore (uid gerado automaticamente) */
  id: string;
  /** Nome da plantação (ex: "Lote A - Milho") */
  name: string;
  /** Vértices do polígono que delimita a área (mínimo 3 para polígono válido) */
  boundaryPoints: GeoPoint[];
  /** Coeficiente de cultura base (Kc) */
  baseKc: number;
  /** Altura máxima da cultura (m) */
  maxHeight: number;
  /** Umidade mínima do solo (%) */
  minMoisture: number;
  /** Umidade máxima do solo (%) */
  maxMoisture: number;
  /** Timestamp de criação no Firestore */
  createdAt: Date;
  /** Timestamp da última atualização no Firestore */
  updatedAt: Date;
}

/**
 * Dados geográficos de um ponto: latitude e longitude
 * Compatível com Firestore GeoPoint
 */
export interface GeoPoint {
  lat: number;
  lon: number;
}

/**
 * Payload para criação de uma nova plantação
 * Não inclui id, userId, timestamps (gerados automaticamente pelo serviço)
 */
export interface CreatePlantationInput {
  name: string;
  boundaryPoints: GeoPoint[];
  baseKc: number;
  maxHeight: number;
  minMoisture: number;
  maxMoisture: number;
}

/**
 * Payload para atualização de plantação
 * Todos os campos são opcionais
 */
export interface UpdatePlantationInput {
  name?: string;
  boundaryPoints?: GeoPoint[];
  baseKc?: number;
  maxHeight?: number;
  minMoisture?: number;
  maxMoisture?: number;
}
