import { Component, ChangeDetectionStrategy, Input } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'hf-history-table',
  standalone: true,
  imports: [CommonModule],
  template: `
    <table class="history-table">
      <thead><tr><th>Data</th><th>Plantação</th><th>Bruto (mm)</th><th>Efetivo (mm)</th><th>Chuva (mm)</th></tr></thead>
      <tbody>
        @for (r of records; track r.date) {
          <tr>
            <td>{{ r.date }}</td>
            <td>{{ r.plantationId }}</td>
            <td>{{ r.totalNeedsGrossMm }}</td>
            <td>{{ r.totalNeedsEffectiveMm }}</td>
            <td>{{ r.totalRainfallMm }}</td>
          </tr>
        }
      </tbody>
    </table>
  `,
  styles: [`.history-table{width:100%;border-collapse:collapse} .history-table th,.history-table td{padding:8px;border:1px solid #eee}`],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HistoryTableComponent {
  @Input() records: any[] = [];
}
