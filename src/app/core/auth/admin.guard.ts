import { inject } from '@angular/core';
import { Auth, authState } from '@angular/fire/auth';
import { CanActivateFn, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ADMIN_EMAILS } from './auth.service';

/**
 * Libera a tela de admin só para os 2 e-mails de ADMIN_EMAILS -- igual
 * à função isAdmin() de firestore.rules (a permissão real é sempre lá;
 * isto é só UX pra não deixar o resto do app navegar pra uma tela vazia).
 */
export const adminGuard: CanActivateFn = async () => {
  const auth = inject(Auth);
  const router = inject(Router);

  const user = await firstValueFrom(authState(auth));
  if (user?.email && ADMIN_EMAILS.includes(user.email)) {
    return true;
  }

  router.navigate(['/dashboard']);
  return false;
};
