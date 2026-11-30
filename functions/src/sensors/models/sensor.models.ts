export interface SensorRecord {
    id: string;
    userId?: string;
    name?: string;
    type?: unknown;
    plantationId?: string | null;
    isActive?: boolean;
    deletedAt?: unknown;
}

export interface SensorSummary {
    id: string;
    name: string;
    isCentral: boolean;
    plantationId: string | null;
    isActive: boolean;
}

export interface SensorReading {
    value: number;
    at: Date;
}

export interface SensorDataCreated {
    id: string;
    data: Record<string, any>;
    time: string;
}
