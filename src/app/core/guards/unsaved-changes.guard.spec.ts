import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Route } from '@angular/router';
import { Observable, firstValueFrom, isObservable, of } from 'rxjs';
import { routes } from '../../app.routes';
import { AuthService } from '../services/auth.service';
import { PendingChanges, unsavedChangesGuard, warnBeforeUnload } from './unsaved-changes.guard';

function setup({ authenticated = true } = {}) {
  TestBed.configureTestingModule({
    providers: [{ provide: AuthService, useValue: { isAuthenticated: signal(authenticated) } }],
  });
}

function screen(
  changed: boolean,
  answer = false,
): PendingChanges & { confirmLeave: ReturnType<typeof vi.fn> } {
  return { hasUnsavedChanges: () => changed, confirmLeave: vi.fn(() => of(answer)) };
}

async function run(component: PendingChanges): Promise<boolean> {
  const result = TestBed.runInInjectionContext(() =>
    unsavedChangesGuard(component, null as never, null as never, null as never),
  );
  return isObservable(result) ? firstValueFrom(result as Observable<boolean>) : (result as boolean);
}

describe('unsavedChangesGuard', () => {
  it('sem alterações, sai sem perguntar', async () => {
    setup();
    const component = screen(false);
    expect(await run(component)).toBe(true);
    expect(component.confirmLeave).not.toHaveBeenCalled();
  });

  it('com alterações, pergunta; "Continuar editando" fica na tela', async () => {
    setup();
    const component = screen(true, false);
    expect(await run(component)).toBe(false);
    expect(component.confirmLeave).toHaveBeenCalledTimes(1);
  });

  it('"Descartar" deixa sair', async () => {
    setup();
    expect(await run(screen(true, true))).toBe(true);
  });

  it('com a sessão encerrada (logout ou sessão expirada), sai sem perguntar', async () => {
    setup({ authenticated: false });
    const component = screen(true);
    expect(await run(component)).toBe(true);
    expect(component.confirmLeave).not.toHaveBeenCalled();
  });
});

describe('warnBeforeUnload', () => {
  it('fechar ou recarregar a aba pede confirmação só com alterações', () => {
    const changed = new Event('beforeunload', { cancelable: true }) as BeforeUnloadEvent;
    warnBeforeUnload(changed, screen(true));
    expect(changed.defaultPrevented).toBe(true);

    const clean = new Event('beforeunload', { cancelable: true }) as BeforeUnloadEvent;
    warnBeforeUnload(clean, screen(false));
    expect(clean.defaultPrevented).toBe(false);
  });
});

describe('rotas de formulário', () => {
  const dashboard = routes.find((r) => r.path === 'admin/dashboard')!.children!;
  const byPath = (path: string): Route => dashboard.find((r) => r.path === path)!;

  it.each(['eventos/novo', 'eventos/:slug/editar', 'tags/nova', 'tags/:id/editar'])(
    '%s pergunta antes de sair com alterações',
    (path) => {
      expect(byPath(path).canDeactivate ?? []).toContain(unsavedChangesGuard);
    },
  );
});
