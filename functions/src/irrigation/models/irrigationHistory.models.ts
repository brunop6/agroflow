export interface IrrigationHistoryEntry {
    plantationId: string;
    date: Date;
    data: Array<{ irrigationId: string; irrigationNeeds: number; effectiveRain: number }>;
}
