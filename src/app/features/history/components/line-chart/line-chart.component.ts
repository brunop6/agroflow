import { Component, ChangeDetectionStrategy, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NgChartsModule } from 'ng2-charts';
import { ChartConfiguration, ChartType } from 'chart.js';
import { ChartDataPoint } from '../../models/aggregated-history.model';

@Component({
  selector: 'hf-line-chart',
  standalone: true,
  imports: [CommonModule, NgChartsModule],
  template: `<div class="chart-container"><canvas baseChart [data]="chartData" [options]="options" [type]="type"></canvas></div>`,
  styles: [`.chart-container{height:320px}`],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LineChartComponent {
  @Input() data: ChartDataPoint[] = [];

  type: ChartType = 'line';
  options: ChartConfiguration['options'] = {
    responsive: true,
    interaction: { mode: 'index', intersect: false },
    stacked: false,
    plugins: { legend: { display: true } },
    scales: {
      y: { type: 'linear', display: true, position: 'left' },
      y1: { type: 'linear', display: true, position: 'right', grid: { drawOnChartArea: false } },
    },
  } as any;

  get chartData() {
    return {
      labels: this.data.map((d) => d.label),
      datasets: [
        { data: this.data.map((d) => d.grossNeeds), label: 'Necessidade Bruta (mm)', yAxisID: 'y' },
        { data: this.data.map((d) => d.effectiveNeeds), label: 'Necessidade Efetiva (mm)', yAxisID: 'y' },
        { data: this.data.map((d) => d.rainfall), label: 'Precipitação (mm)', yAxisID: 'y1', type: 'bar' as ChartType },
      ],
    } as ChartConfiguration['data'];
  }
}
