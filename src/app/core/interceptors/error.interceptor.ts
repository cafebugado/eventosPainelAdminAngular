import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import * as Sentry from '@sentry/angular';
import { catchError, throwError } from 'rxjs';
import { NotificationService } from '../../shared/services/notification.service';
import { formatApiErrorDetail } from '../http/api-error-message';
import { environment } from '../../../environments/environment';
import { IS_CREDENTIAL_ERROR, SKIP_ERROR_NOTIFICATION } from '../http/error-notification.context';
import { AuthService } from '../services/auth.service';

export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const notification = inject(NotificationService);
  const auth = inject(AuthService);
  const router = inject(Router);
  const skipNotification = req.context.get(SKIP_ERROR_NOTIFICATION);

  return next(req).pipe(
    catchError((error) => {
      // Sessão expirada: 401 da nossa API, com alguém logado, que não seja erro
      // de credencial. Vale mesmo quando a tela pediu para não notificar.
      const apiUnauthorized = error.status === 401 && req.url.startsWith(environment.apiUrl);
      const sessionExpired =
        apiUnauthorized && auth.isAuthenticated() && !req.context.get(IS_CREDENTIAL_ERROR)(error?.error?.detail);
      // Requisições que saíram com token e voltaram depois do logout: a sessão
      // já foi tratada pela primeira, então não mostram outro aviso.
      const alreadyLoggedOut = apiUnauthorized && !auth.isAuthenticated() && req.headers.has('Authorization');

      if (alreadyLoggedOut) {
        return throwError(() => error);
      }

      if (sessionExpired) {
        auth.signOut().subscribe();
        router.navigate(['/admin']);
        notification.showNotification('Sessão expirada. Faça login novamente.', 'error');
      } else {
        if (error.status >= 500 && !skipNotification) {
          Sentry.captureException(error, {
            extra: { url: req.url, method: req.method, status: error.status },
          });
        }
        if (!skipNotification) {
          const fallback = typeof error?.message === 'string' && error.message ? error.message : undefined;
          notification.showNotification(formatApiErrorDetail(error?.error?.detail, fallback), 'error');
        }
      }
      return throwError(() => error);
    }),
  );
};
