// Mesmo prazo do front (src/app/core/trash): o site também apaga os vencidos ao abrir a lixeira.
export const DIAS_LIXEIRA = 30;

export interface PurgeTrashResult {
    lavouras: number;
    irrigacoes: number;
    sensores: number;
    medidores: number;
}
