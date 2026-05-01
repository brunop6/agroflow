import { Pipe, PipeTransform } from '@angular/core';

@Pipe({
  name: 'volumeUnit',
})
export class VolumeUnitPipe implements PipeTransform {
  transform(value: number | null | undefined): string {
    if (!Number.isFinite(value)) {
      return '-';
    }

    const liters = value as number;
    const absLiters = Math.abs(liters);

    if (absLiters >= 1_000_000) {
      return `${this.format(liters / 1_000_000)} ML`;
    }

    if (absLiters >= 1_000) {
      return `${this.format(liters / 1_000)} kL`;
    }

    return `${this.format(liters)} L`;
  }

  private format(value: number): string {
    return new Intl.NumberFormat('pt-BR', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }).format(value);
  }
}
