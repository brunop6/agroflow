import { ChangeDetectionStrategy, Component } from '@angular/core';
import { AuthenticatedLayoutComponent } from './shared/components/authenticated-layout/authenticated-layout.component';

@Component({
  selector: 'app-root',
  imports: [AuthenticatedLayoutComponent],
  templateUrl: './app.html',
  styleUrl: './app.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {}
