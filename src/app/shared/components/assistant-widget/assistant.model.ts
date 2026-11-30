export interface AssistantLink {
    path: string;
    label: string;
}

export interface AssistantMessage {
    role: 'user' | 'model';
    text: string;
    links?: AssistantLink[];
    devReportId?: string | null;
    supportTicketId?: string | null;
    error?: boolean;
}

export interface AssistantRequest {
    message: string;
    history?: Array<{ role: 'user' | 'model'; text: string }>;
}

export interface AssistantResponse {
    reply: string;
    links: AssistantLink[];
    devReportId: string | null;
    supportTicketId: string | null;
}
