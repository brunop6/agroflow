import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ChartConfiguration } from 'chart.js';
import { NgChartsModule } from 'ng2-charts';
import { HistoryPieModel } from '../../models/aggregated-history.model';

@Component({
  selector: 'hf-history-pie',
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
export class HistoryPieComponent {
  readonly title = input<string | null>(null);
  readonly description = input<string | null>(null);
  readonly chartModel = input.required<HistoryPieModel>();
  readonly chartType = input<'doughnut'>('doughnut');

  readonly chartOptions = input<ChartConfiguration<'doughnut'>['options']>({
    responsive: true,
    maintainAspectRatio: false,
    cutout: '58%',
    plugins: {
      legend: {
        display: true,
        position: 'bottom',
      },
    },
  });

  readonly chartData = computed<ChartConfiguration<'doughnut'>['data']>(() => {
    const model = this.chartModel();

    return {
      labels: model.labels,
      datasets: [
        {
          type: 'doughnut',
          data: model.values,
          backgroundColor: model.colors,
          borderColor: model.colors,
          borderWidth: 1,
        },
      ],
    } as ChartConfiguration<'doughnut'>['data'];
  });
}