import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { AuthService } from '../../core/services/auth.service';
import { NotificationService } from '../../shared/services/notification.service';
import { DEFAULT_AFTER_LOGIN, consumeOAuthRedirect } from '../../core/guards/login-redirect';

@Component({
  selector: 'app-auth-callback',
  imports: [MatProgressSpinnerModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div style="display:flex;align-items:center;justify-content:center;min-height:100vh;">
      <mat-spinner diameter="48"></mat-spinner>
    </div>
  `,
})
export class AuthCallback {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly notification = inject(NotificationService);

  constructor() {
    const code = this.route.snapshot.queryParamMap.get('code');
    // Lida e apagada logo: não pode sobrar para um próximo login.
    const target = consumeOAuthRedirect() ?? DEFAULT_AFTER_LOGIN;

    if (!code) {
      this.router.navigate(['/admin']);
      return;
    }

    const provider = this.auth.consumeOAuthProvider();

    this.auth.oauthCallback(code, provider).subscribe({
      next: () => this.router.navigateByUrl(target),
      error: () => {
        this.notification.showNotification('Falha na autenticação. Tente novamente.', 'error');
        this.router.navigate(['/admin']);
      },
    });
  }
}
