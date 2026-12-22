import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, UrlTree, provideRouter } from '@angular/router';
import { Role } from '../models/user.model';
import { AuthService } from '../services/auth.service';
import { authGuard } from './auth.guard';
import { permissionGuard } from './permission.guard';

function setup(role: Role | null) {
  const user = role ? { id: 'u-1', email: 'pessoa@exemplo.test', role } : null;
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      {
        provide: AuthService,
        useValue: { currentUser: signal(user), isAuthenticated: signal(!!user) },
      },
    ],
  });
}

function runAuth() {
  return TestBed.runInInjectionContext(() =>
    authGuard({} as ActivatedRouteSnapshot, { url: '/admin/dashboard' } as never),
  );
}

function runPermission(permission?: string) {
  const route = { data: permission ? { permission } : {} } as unknown as ActivatedRouteSnapshot;
  return TestBed.runInInjectionContext(() => permissionGuard(route, {} as never));
}

function redirectOf(result: unknown): string | null {
  return result instanceof UrlTree ? TestBed.inject(Router).serializeUrl(result) : null;
}

describe('authGuard', () => {
  it('deixa entrar quem tem sessão', () => {
    setup('participante');
    expect(runAuth()).toBe(true);
  });

  it('manda para o login quem não tem sessão', () => {
    setup(null);
    expect(redirectOf(runAuth())).toBe('/admin');
  });
});

describe('permissionGuard', () => {
  it('rota sem permissão exigida fica aberta', () => {
    setup('participante');
    expect(runPermission()).toBe(true);
  });

  it('deixa entrar quem tem a permissão da rota', () => {
    setup('admin');
    expect(runPermission('canReviewEvents')).toBe(true);
  });

  it('manda para Eventos quem não tem a permissão', () => {
    setup('moderador');
    expect(redirectOf(runPermission('canReviewEvents'))).toBe('/admin/dashboard/eventos');
  });

  it('sem sessão, nenhuma rota com permissão abre', () => {
    setup(null);
    expect(redirectOf(runPermission('canCreateEvents'))).toBe('/admin/dashboard/eventos');
  });
});
