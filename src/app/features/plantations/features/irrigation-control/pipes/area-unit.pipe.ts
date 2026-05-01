import { Pipe, PipeTransform } from '@angular/core';

@Pipe({
  name: 'areaUnit',
})
export class AreaUnitPipe implements PipeTransform {
  transform(value: number | null | undefined): string {
    if (!Number.isFinite(value)) {
      return '-';
    }

    const areaInSquareMeters = value as number;
    const absArea = Math.abs(areaInSquareMeters);

    if (absArea >= 1_000_000) {
      return `${this.format(areaInSquareMeters / 1_000_000)} km2`;
    }

    if (absArea >= 10_000) {
      return `${this.format(areaInSquareMeters / 10_000)} ha`;
    }

    return `${this.format(areaInSquareMeters)} m2`;
  }

  private format(value: number): string {
    return new Intl.NumberFormat('pt-BR', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }).format(value);
  }
}
