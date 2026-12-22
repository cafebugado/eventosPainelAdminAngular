import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { DEFAULT_AFTER_LOGIN, REDIRECT_PARAM, safeRedirect } from './login-redirect';

export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (auth.isAuthenticated()) {
    return true;
  }

  // Guarda a página pedida para voltar a ela depois do login.
  const target = state?.url === DEFAULT_AFTER_LOGIN ? null : safeRedirect(state?.url);
  return router.createUrlTree(
    ['/admin'],
    target ? { queryParams: { [REDIRECT_PARAM]: target } } : {},
  );
};
