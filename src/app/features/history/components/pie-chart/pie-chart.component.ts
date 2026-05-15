import { Component, ChangeDetectionStrategy, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NgChartsModule } from 'ng2-charts';
import { ChartConfiguration } from 'chart.js';
import { HistoryPieModel } from '../../models/aggregated-history.model';

@Component({
  selector: 'hf-pie-chart',
  standalone: true,
  imports: [CommonModule, NgChartsModule],
  template: `<div class="chart-container"><canvas baseChart [data]="chartData" [options]="options" [type]="type"></canvas></div>`,
  styles: [`.chart-container{height:320px}`],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PieChartComponent {
  @Input() data: HistoryPieModel = { labels: [], values: [], colors: [] };

  type: 'doughnut' = 'doughnut';
  options: ChartConfiguration<'doughnut'>['options'] = { responsive: true, cutout: '58%' };

  get chartData() {
    return {
      labels: this.data.labels,
      datasets: [
        {
          type: 'doughnut',
          data: this.data.values,
          backgroundColor: this.data.colors,
          borderColor: this.data.colors,
          borderWidth: 1,
        },
      ],
    } as ChartConfiguration<'doughnut'>['data'];
  }
}
