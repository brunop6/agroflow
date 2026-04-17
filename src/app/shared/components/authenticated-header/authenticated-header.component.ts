import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';

@Component({
  selector: 'app-authenticated-header',
  imports: [CommonModule, RouterLink],
  templateUrl: './authenticated-header.component.html',
  styleUrl: './authenticated-header.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuthenticatedHeaderComponent {
  private readonly authService = inject(AuthService);

  readonly currentUserData = this.authService.currentUserData;
}
