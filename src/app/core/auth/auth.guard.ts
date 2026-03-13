import { Injectable, inject } from '@angular/core';
import { Router, CanActivateFn } from '@angular/router';
import { AuthSessionService } from './auth-session.service';
import { firstValueFrom } from 'rxjs';
import { map } from 'rxjs/operators';

@Injectable({ providedIn: 'root' })
export class AuthGuardService {
  private authSessionService = inject(AuthSessionService);
  private router = inject(Router);

  canActivate = async (): Promise<boolean> => {
    const isAuthenticated = await firstValueFrom(
      this.authSessionService.currentUser$.pipe(
        map((user) => !!user),
      ),
    );

    if (!isAuthenticated) {
      this.router.navigate(['/sign-in']);
      return false;
    }

    return true;
  };
}

export const authGuard: CanActivateFn = (route, state) => {
  const authGuardService = inject(AuthGuardService);
  return authGuardService.canActivate();
};
