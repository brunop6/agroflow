import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ChartConfiguration, ChartType } from 'chart.js';
import { NgChartsModule } from 'ng2-charts';
import { HistoryChartModel } from '../../models/aggregated-history.model';

@Component({
  selector: 'hf-history-mixed-chart',
  imports: [CommonModule, NgChartsModule],
  template: `
    <section class="history-chart">
      @if (title() || description()) {
        <header class="history-chart__header">
          @if (title()) {
            <h2 class="history-chart__title">{{ title() }}</h2>
          }
          @if (description()) {
            <p class="history-chart__description">{{ description() }}</p>
          }
        </header>
      }

      <div class="history-chart__canvas">
        <canvas baseChart [data]="chartData()" [options]="chartOptions()" [type]="chartType()"></canvas>
      </div>
    </section>
  `,
  styles: [
    `
      .history-chart {
        display: grid;
        gap: 0.75rem;
        padding: 1rem;
        min-height: 24rem;
        border-radius: 1.2rem;
        border: 1px solid color-mix(in srgb, var(--color-border) 72%, transparent);
        background: #fff;
      }

      .history-chart__header {
        display: grid;
        gap: 0.25rem;
      }

      .history-chart__title {
        margin: 0;
        font-size: 1.1rem;
      }

      .history-chart__description {
        margin: 0;
        color: var(--color-text-secondary);
      }

      .history-chart__canvas {
        min-height: 20rem;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HistoryMixedChartComponent {
  readonly title = input<string | null>(null);
  readonly description = input<string | null>(null);
  readonly chartModel = input.required<HistoryChartModel>();
  readonly chartType = input<ChartType>('bar');

  readonly chartOptions = input<ChartConfiguration['options']>({
    responsive: true,
    maintainAspectRatio: false,
    interaction: {
      mode: 'index',
      intersect: false,
    },
    plugins: {
      legend: {
        display: true,
        position: 'bottom',
      },
      tooltip: {
        mode: 'index',
        intersect: false,
      },
    },
    scales: {
      y: {
        type: 'linear',
        display: true,
        position: 'left',
        title: {
          display: true,
          text: 'mm',
        },
      },
      y1: {
        type: 'linear',
        display: true,
        position: 'right',
        grid: {
          drawOnChartArea: false,
        },
        title: {
          display: true,
          text: 'mm',
        },
      },
    },
  });

  readonly chartData = computed<ChartConfiguration['data']>(() => {
    const model = this.chartModel();

    return {
      labels: model.labels,
      datasets: model.datasets.map((dataset) => ({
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
    };
  });
}