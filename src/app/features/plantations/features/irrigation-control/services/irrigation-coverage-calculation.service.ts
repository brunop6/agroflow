import { Injectable } from '@angular/core';
import { WeatherPointResult } from '../../../../../core/weather';
import {
  IrrigationCalculationResult,
  IrrigationCoveragePointMapping,
  PlantationIrrigation,
} from '../../../models/irrigation.model';
import { HistoryIrrigationExecutionItem } from '../../../models/history.model';
import { GridPoint, MapCoordinate } from '../../../../../shared/components/map/map.models';

@Injectable({
  providedIn: 'root',
})
export class IrrigationCoverageCalculationService {
  buildCoverageMapping(
    irrigations: PlantationIrrigation[],
    points: GridPoint[],
    containsPoint: (point: MapCoordinate, polygon: MapCoordinate[]) => boolean
  ): IrrigationCoveragePointMapping[] {
    return irrigations.map((irrigation) => ({
      irrigationId: irrigation.id,
      irrigationType: irrigation.irrigationType,
      pointIds: points
        .filter((point) => containsPoint(point, irrigation.coveragePoints))
        .map((point) => point.id),
    }));
  }

  canEnableCalculation(input: {
    weatherTotal: number;
    weatherFailures: number;
    hasValidAgronomicParams: boolean;
    hasIrrigationSystems: boolean;
    isCoverageValid: boolean;
    isExtractingWeather: boolean;
    isSavingHistory: boolean;
    isContextLoading: boolean;
  }): boolean {
    return (
      input.weatherTotal > 0 &&
      input.weatherFailures === 0 &&
      input.hasValidAgronomicParams &&
      input.hasIrrigationSystems &&
      input.isCoverageValid &&
      !input.isExtractingWeather &&
      !input.isSavingHistory &&
      !input.isContextLoading
    );
  }

  averageFirstDayByPoints(
    results: Array<WeatherPointResult & { status: 'ready' }>,
    defaults: { windSpeed: number; humidity: number }
  ): {
    averageTMax: number;
    averageTMin: number;
    averageTMed: number;
    averageRa: number;
    averageRainMm: number;
    averageHumidity: number;
    averageWindSpeed: number;
  } {
    const days = results
      .map((item) => item.weatherData?.daily[0])
      .filter((day): day is NonNullable<WeatherPointResult['weatherData']>['daily'][number] => !!day);

    if (days.length === 0) {
      return {
        averageTMax: 0,
        averageTMin: 0,
        averageTMed: 0,
        averageRa: 0,
        averageRainMm: 0,
        averageHumidity: defaults.humidity,
        averageWindSpeed: defaults.windSpeed,
      };
    }

    return {
      averageTMax: this.average(days.map((day) => day.temp.max)),
      averageTMin: this.average(days.map((day) => day.temp.min)),
      averageTMed: this.average(days.map((day) => day.temp.day)),
      averageRa: this.average(days.map((day) => day.Ra)),
      averageRainMm: this.average(days.map((day) => day.rain ?? 0)),
      averageHumidity: this.average(days.map((day) => day.humidity), defaults.humidity),
      averageWindSpeed: this.average(days.map((day) => day.wind_speed), defaults.windSpeed),
    };
  }

  calculateLiters(irrigationNeedsMm: number, coveredAreaM2: number): number {
    return irrigationNeedsMm * coveredAreaM2;
  }

  toHistoryItems(results: IrrigationCalculationResult[]): HistoryIrrigationExecutionItem[] {
    return results.map((item) => ({
      irrigationId: item.irrigationId,
      irrigationNeeds: item.irrigationNeedsMm,
      effectiveRain: item.effectiveRainMm,
    }));
  }

  private average(values: number[], fallback = 0): number {
    const validValues = values.filter((value) => Number.isFinite(value));
    if (validValues.length === 0) {
      return fallback;
    }

    const total = validValues.reduce((sum, value) => sum + value, 0);
    return total / validValues.length;
  }
}
