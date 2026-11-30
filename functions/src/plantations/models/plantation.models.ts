export interface PlantationSummary {
    id: string;
    name: string;
    baseKc: number;
    minMoisture: number;
    maxMoisture: number;
}

export interface PlantationRecord extends PlantationSummary {
    deletedAt: unknown;
}
