import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { DashboardSummary } from '../../../core/models/dashboard.model';
import { DashboardService } from '../../../core/services/dashboard.service';
import { Painel } from './painel';

const SUMMARY = {
  eventos: {
    total: 12,
    meus_eventos: 3,
    hoje: 1,
    semana: 2,
    mes: 5,
    ano: 12,
    diurno: 4,
    noturno: 8,
  },
  comunidades: 4,
  contribuintes: 6,
  fotos: 30,
  usuarios: 9,
  proximos_eventos: [],
  pendentes_revisao: [],
  atividade_recente: [],
  atividade_usuarios: [],
} as unknown as DashboardSummary;

describe('Painel', () => {
  function setup(first: Observable<DashboardSummary>) {
    TestBed.configureTestingModule({
      imports: [Painel],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    const getSummary = vi
      .spyOn(TestBed.inject(DashboardService), 'getSummary')
      .mockReturnValue(first);
    const fixture = TestBed.createComponent(Painel);
    fixture.detectChanges();
    return { fixture, getSummary };
  }

  it('com a API fora do ar, mostra o erro e não números zerados nem lista vazia', () => {
    const { fixture } = setup(throwError(() => ({ status: 0 })));
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('app-load-error')).not.toBeNull();
    expect(el.querySelectorAll('.stat-value, .period-value')).toHaveLength(0);
    expect(el.textContent).not.toContain('Nenhum evento');
  });

  it('tentar novamente carrega os números', () => {
    const { fixture, getSummary } = setup(throwError(() => ({ status: 503 })));
    getSummary.mockReturnValue(of(SUMMARY));

    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('app-load-error button')!
      .click();
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(getSummary).toHaveBeenCalledTimes(2);
    expect(el.querySelector('app-load-error')).toBeNull();
    expect(el.querySelector('.stat--lead .stat-value')?.textContent?.trim()).toBe('12');
  });
});
