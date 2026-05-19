import { Component, ChangeDetectionStrategy, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NgChartsModule } from 'ng2-charts';
import { ChartConfiguration, ChartType } from 'chart.js';
import { HistoryChartModel } from '../../models/aggregated-history.model';

@Component({
  selector: 'hf-line-chart',
  standalone: true,
  imports: [CommonModule, NgChartsModule],
  template: `<div class="chart-container"><canvas baseChart [data]="chartData" [options]="options" [type]="type"></canvas></div>`,
  styles: [`.chart-container{height:320px}`],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LineChartComponent {
  @Input() data: HistoryChartModel = { labels: [], datasets: [] };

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
      labels: this.data.labels,
      datasets: this.data.datasets.map((dataset) => ({
        type: dataset.type,
        data: dataset.data,
        label: dataset.label,
        backgroundColor: dataset.backgroundColor,
        borderColor: dataset.borderColor,
        borderWidth: dataset.borderWidth ?? 2,
        yAxisID: dataset.yAxisID,
        stack: dataset.stack,
        order: dataset.order,
        fill: dataset.fill,
        tension: dataset.tension,
        pointRadius: dataset.pointRadius,
        pointHoverRadius: dataset.pointHoverRadius,
      })),
    } as ChartConfiguration['data'];
  }
}
