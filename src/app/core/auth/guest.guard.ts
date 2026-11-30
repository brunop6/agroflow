import { inject } from '@angular/core';
import { Auth, authState } from '@angular/fire/auth';
import { CanActivateFn, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';

/**
 * Libera sign-in e sign-up só para quem não está logado; quem já tem sessão
 * vai para o dashboard (senão a tela aparece dentro do layout com a sidebar).
 */
export const guestGuard: CanActivateFn = async () => {
  const auth = inject(Auth);
  const router = inject(Router);

  // o primeiro valor só chega depois que o Firebase restaura a sessão salva
  const user = await firstValueFrom(authState(auth));
  return user ? router.createUrlTree(['/dashboard']) : true;
};
