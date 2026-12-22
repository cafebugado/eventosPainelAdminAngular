import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSelect } from '@angular/material/select';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { Role, UserRoleRead } from '../../../core/models/user.model';
import { AuthService } from '../../../core/services/auth.service';
import { RoleService } from '../../../core/services/role.service';
import { ConfirmDialogData } from '../../../shared/components/confirm-dialog/confirm-dialog';
import { Users } from './users';

describe('Users', () => {
  it('com a API fora do ar, mostra o erro em vez de "Nenhum usuário encontrado" e tenta de novo', async () => {
    TestBed.configureTestingModule({
      imports: [Users],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    const load = vi
      .spyOn(TestBed.inject(RoleService), 'getUsers')
      .mockImplementation(() => throwError(() => ({ status: 0 })));
    const fixture = TestBed.createComponent(Users);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('app-load-error')).not.toBeNull();
    expect(el.textContent).not.toContain('Nenhum usuário encontrado');

    const calls = load.mock.calls.length;
    el.querySelector<HTMLButtonElement>('app-load-error button')!.click();
    await fixture.whenStable();
    expect(load.mock.calls.length).toBe(calls + 1);
  });

  describe('mudar permissão', () => {
    const ANA: UserRoleRead = {
      user_id: 'u-ana',
      role: 'moderador',
      created_at: '2026-01-01',
      updated_at: '2026-01-01',
      email: 'ana@exemplo.test',
      nome: 'Ana',
      sobrenome: 'Souza',
    };

    let dialogClosed: Subject<boolean | undefined>;
    let openDialog: ReturnType<typeof vi.fn>;
    let assign: ReturnType<typeof vi.spyOn>;

    async function setup(user: UserRoleRead = ANA) {
      TestBed.configureTestingModule({
        imports: [Users],
        providers: [
          provideHttpClient(),
          provideHttpClientTesting(),
          provideRouter([]),
          {
            provide: AuthService,
            useValue: {
              currentUser: signal({ id: 'u-eu', email: 'eu@exemplo.test', role: 'super_admin' }),
            },
          },
        ],
      });
      const roles = TestBed.inject(RoleService);
      vi.spyOn(roles, 'getUsers').mockReturnValue(of([{ ...user }]));
      assign = vi.spyOn(roles, 'assignUserRole');
      dialogClosed = new Subject();
      openDialog = vi.fn(() => ({ afterClosed: () => dialogClosed }));
      vi.spyOn(TestBed.inject(MatDialog), 'open').mockImplementation(openDialog as never);

      const fixture = TestBed.createComponent(Users);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      const select = fixture.debugElement.query(By.directive(MatSelect))
        .componentInstance as MatSelect;
      const removeButton = () =>
        (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
          'button[aria-label^="Remover acesso"]',
        )!;
      return { fixture, select, removeButton };
    }

    function choose(select: MatSelect, role: Role) {
      select.open();
      select.options.find((option) => option.value === role)!._selectViaInteraction();
    }

    function confirmMessage(): ConfirmDialogData {
      const [, config] = openDialog.mock.calls.at(-1) as [unknown, { data: ConfirmDialogData }];
      return config.data;
    }

    it('pede confirmação com o nome, a permissão atual e a nova antes de chamar a API', async () => {
      const { select } = await setup();

      choose(select, 'participante');

      expect(assign).not.toHaveBeenCalled();
      expect(openDialog).toHaveBeenCalledTimes(1);
      const { message } = confirmMessage();
      expect(message).toContain('Ana Souza');
      expect(message).toContain('Moderador');
      expect(message).toContain('Participante');
    });

    it.each<[Role, string]>([
      ['admin', 'Administrador'],
      ['super_admin', 'Super Admin'],
    ])('ao promover para %s, explica o que a pessoa passa a poder fazer', async (role, label) => {
      const { select } = await setup();

      choose(select, role);

      const { message } = confirmMessage();
      expect(message).toContain(label);
      expect(message).toMatch(/passa a poder/);
    });

    it('rebaixar não traz a explicação de promoção', async () => {
      const { select } = await setup();

      choose(select, 'participante');

      expect(confirmMessage().message).not.toMatch(/passa a poder/);
    });

    it('rebaixar de Super Admin para Administrador não fala como promoção', async () => {
      const { select } = await setup({ ...ANA, role: 'super_admin' });

      choose(select, 'admin');

      expect(confirmMessage().message).toContain('de Super Admin para Administrador');
      expect(confirmMessage().message).not.toMatch(/passa a poder/);
    });

    it('com o seletor fechado, a seta abre a lista em vez de pedir confirmação a cada tecla', async () => {
      const { fixture, select } = await setup();
      const trigger = fixture.debugElement.query(By.directive(MatSelect))
        .nativeElement as HTMLElement;

      trigger.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowDown', keyCode: 40, bubbles: true }),
      );
      await fixture.whenStable();
      fixture.detectChanges();

      expect(openDialog).not.toHaveBeenCalled();
      expect(select.value).toBe('moderador');
      expect(select.panelOpen).toBe(true);
    });

    it.each([
      ['cancelar', false],
      ['fechar sem responder', undefined],
    ])('ao %s, não muda nada e o seletor volta ao valor real', async (_, answer) => {
      const { fixture, select } = await setup();

      choose(select, 'super_admin');
      dialogClosed.next(answer);
      dialogClosed.complete();
      fixture.detectChanges();

      expect(assign).not.toHaveBeenCalled();
      expect(select.value).toBe('moderador');
    });

    it('se a API falhar, o seletor volta ao valor real e a linha é liberada', async () => {
      const { fixture, select, removeButton } = await setup();
      assign.mockReturnValue(throwError(() => ({ status: 500 })));

      choose(select, 'admin');
      dialogClosed.next(true);
      fixture.detectChanges();

      expect(assign).toHaveBeenCalledWith('u-ana', 'admin');
      expect(select.value).toBe('moderador');
      expect(select.disabled).toBe(false);
      expect(removeButton().disabled).toBe(false);
    });

    it('bloqueia a linha enquanto a mudança está em andamento', async () => {
      const { fixture, select, removeButton } = await setup();
      const response = new Subject<UserRoleRead>();
      assign.mockReturnValue(response);

      choose(select, 'admin');
      dialogClosed.next(true);
      fixture.detectChanges();

      expect(select.disabled).toBe(true);
      expect(removeButton().disabled).toBe(true);

      response.next({ ...ANA, role: 'admin' });
      response.complete();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      const after = fixture.debugElement.query(By.directive(MatSelect))
        .componentInstance as MatSelect;
      expect(after.disabled).toBe(false);
    });
  });
});
