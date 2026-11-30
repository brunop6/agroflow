export const ONE_CALL_BLOCKS = ["current", "minutely", "hourly", "daily", "alerts"] as const;

export type OneCallBlock = (typeof ONE_CALL_BLOCKS)[number];

export interface GetWeatherDataRequest {
    lat: number;
    lon: number;
    exclude?: string;
}

export interface OneCallQuery {
    lat: number;
    lon: number;
    exclude: string;
    units: "metric";
    lang: "pt_br";
}

export type OneCallResponse = Record<string, unknown>;
