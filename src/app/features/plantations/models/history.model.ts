export interface HistoryIrrigationExecutionItem {
  irrigationId: string;
  irrigationNeeds: number;
  effectiveRain: number;
}

export interface CreateHistoryRecordInput {
  plantationId: string;
  date: Date;
  data: HistoryIrrigationExecutionItem[];
}

export interface PlantationHistoryRecord extends CreateHistoryRecordInput {
  id: string;
  uid: string;
  createdAt: Date;
  updatedAt: Date;
}
