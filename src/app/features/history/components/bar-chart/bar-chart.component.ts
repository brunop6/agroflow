import { Component, ChangeDetectionStrategy, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NgChartsModule } from 'ng2-charts';
import { ChartConfiguration, ChartType } from 'chart.js';
import { ChartDataPoint } from '../../models/aggregated-history.model';

@Component({
  selector: 'hf-bar-chart',
  standalone: true,
  imports: [CommonModule, NgChartsModule],
  template: `<div class="chart-container"><canvas baseChart [data]="chartData" [options]="options" [type]="type"></canvas></div>`,
  styles: [`.chart-container{height:320px}`],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BarChartComponent {
  @Input() data: ChartDataPoint[] = [];

  type: ChartType = 'bar';
  options: ChartConfiguration['options'] = { responsive: true } as any;

  get chartData() {
    return {
      labels: this.data.map((d) => d.label),
      datasets: [{ data: this.data.map((d) => d.grossNeeds), label: 'Necessidade Bruta (mm)' }],
    } as ChartConfiguration['data'];
  }
}
