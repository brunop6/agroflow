export interface WeatherCondition {
  description: string;
  icon: string;
  id: number;
  main: string;
}

export interface WeatherFeelsLike {
  day: number;
  eve: number;
  morn: number;
  night: number;
}

export interface WeatherTemperature {
  day: number;
  eve: number;
  max: number;
  min: number;
  morn: number;
  night: number;
}

export interface DailyForecast {
  clouds: number;
  dew_point: number;
  dt: number;
  feels_like: WeatherFeelsLike;
  humidity: number;
  moon_phase: number;
  moonrise: number;
  moonset: number;
  pop: number;
  pressure: number;
  Ra: number;
  rain?: number;
  summary: string;
  sunrise: number;
  sunset: number;
  temp: WeatherTemperature;
  uvi: number;
  weather: WeatherCondition[];
  wind_deg: number;
  wind_gust: number;
  wind_speed: number;
}

export interface WeatherAlert {
  sender_name?: string;
  event?: string;
  start?: number;
  end?: number;
  description?: string;
  tags?: string[];
}

export interface WeatherInterface {
  alerts: WeatherAlert[];
  daily: DailyForecast[];
}

export interface LocationInterface {
  lat: number;
  lon: number;
  address: string;
}

export type LocaltionInterface = LocationInterface;

export interface ExtractedRainData {
  date: string;
  probability: string;
  volume: string;
  Ra: string;
  humidity: string;
  temp: string;
}

export interface WeatherState {
  status: 'empty' | 'ready';
  location: LocationInterface | null;
  weatherData: WeatherInterface | null;
}

export interface GetWeatherDataPayload {
  lat: number;
  lon: number;
  exclude?: string;
}

export interface WeatherPointRequest {
  id?: string;
  lat: number;
  lon: number;
}

export interface WeatherPointResult {
  id: string;
  lat: number;
  lon: number;
  status: 'ready' | 'error';
  weatherData: WeatherInterface | null;
  errorMessage?: string;
}
