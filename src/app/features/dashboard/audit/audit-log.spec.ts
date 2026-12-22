import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { throwError } from 'rxjs';
import { AuditService } from '../../../core/services/audit.service';
import { AuditLog } from './audit-log';

describe('AuditLog', () => {
  it('com a API fora do ar, mostra o erro em vez de "Nenhum registro encontrado" e tenta de novo', async () => {
    TestBed.configureTestingModule({
      imports: [AuditLog],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    const load = vi
      .spyOn(TestBed.inject(AuditService), 'getAuditLogs')
      .mockImplementation(() => throwError(() => ({ status: 0 })));
    const fixture = TestBed.createComponent(AuditLog);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('app-load-error')).not.toBeNull();
    expect(el.textContent).not.toContain('Nenhum registro encontrado');

    const calls = load.mock.calls.length;
    el.querySelector<HTMLButtonElement>('app-load-error button')!.click();
    await fixture.whenStable();
    expect(load.mock.calls.length).toBe(calls + 1);
  });
});
