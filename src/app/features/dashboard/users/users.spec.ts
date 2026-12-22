import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { throwError } from 'rxjs';
import { RoleService } from '../../../core/services/role.service';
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
});
