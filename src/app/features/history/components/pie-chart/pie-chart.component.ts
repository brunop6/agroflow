import { Component, ChangeDetectionStrategy, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NgChartsModule } from 'ng2-charts';
import { ChartConfiguration, ChartType } from 'chart.js';
import { IrrigationTypeMetrics } from '../../models/aggregated-history.model';

@Component({
  selector: 'hf-pie-chart',
  standalone: true,
  imports: [CommonModule, NgChartsModule],
  template: `<div class="chart-container"><canvas baseChart [data]="chartData" [options]="options" [type]="type"></canvas></div>`,
  styles: [`.chart-container{height:320px}`],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PieChartComponent {
  @Input() data: IrrigationTypeMetrics[] = [];

  type: ChartType = 'doughnut';
  options: ChartConfiguration['options'] = { responsive: true } as any;

  get chartData() {
    return {
      labels: this.data.map((d) => d.irrigationType),
      datasets: [{ data: this.data.map((d) => d.totalNeeds), label: 'Necessidade por tipo de irrigação' }],
    } as ChartConfiguration['data'];
  }
}
