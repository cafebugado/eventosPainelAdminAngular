import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { NEVER, of, throwError } from 'rxjs';
import { EventoMetrics } from '../../../core/models/evento.model';
import { EventService } from '../../../core/services/event.service';
import { Metricas } from './metricas';

const METRICS = {
  total_eventos: 12,
  media_eventos_por_semana: 1.5,
  por_dia_semana: [{ dia_semana: 'Quarta', total: 5, percentual: 41.7 }],
  por_periodo: [{ periodo: 'Noturno', total: 8 }],
  por_modalidade: [{ modalidade: 'Online', total: 7 }],
  por_cidade: [{ cidade: 'São Paulo', estado: 'SP', total: 5 }],
  por_status: [{ status: 'publicado', total: 9 }],
  top_tags: [{ tag_id: 't1', nome: 'Angular', cor: '#dd0031', total: 6 }],
  evolucao_mensal: [{ ano_mes: '2026-12', total: 5 }],
} as EventoMetrics;

describe('Metricas', () => {
  it('com a API fora do ar, mostra o erro e tenta de novo', () => {
    // O ThemeService lê a preferência do sistema; o jsdom não implementa matchMedia.
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    TestBed.configureTestingModule({
      imports: [Metricas],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const getMetrics = vi
      .spyOn(TestBed.inject(EventService), 'getEventMetrics')
      .mockImplementation(() => throwError(() => ({ status: 0 })));
    const fixture = TestBed.createComponent(Metricas);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('app-load-error')).not.toBeNull();

    el.querySelector<HTMLButtonElement>('app-load-error button')!.click();
    expect(getMetrics).toHaveBeenCalledTimes(2);
    vi.unstubAllGlobals();
  });

  it('cada gráfico pode receber foco e tem nome, para a área rolável ser alcançável por teclado', () => {
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    TestBed.configureTestingModule({
      imports: [Metricas],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    vi.spyOn(TestBed.inject(EventService), 'getEventMetrics').mockReturnValue(of(METRICS));
    const fixture = TestBed.createComponent(Metricas);
    fixture.detectChanges();

    const canvases = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('canvas'));
    expect(canvases.length).toBeGreaterThan(0);
    for (const canvas of canvases) {
      expect(canvas.getAttribute('tabindex')).toBe('0');
      expect(canvas.getAttribute('role')).toBe('img');
      expect(canvas.getAttribute('aria-label')).toMatch(/^Gráfico: /);
    }
    vi.unstubAllGlobals();
  });

  it('o carregamento tem nome acessível', () => {
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    TestBed.configureTestingModule({
      imports: [Metricas],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    vi.spyOn(TestBed.inject(EventService), 'getEventMetrics').mockReturnValue(NEVER);
    const fixture = TestBed.createComponent(Metricas);
    fixture.detectChanges();

    const spinner = (fixture.nativeElement as HTMLElement).querySelector('mat-spinner');
    expect(spinner?.getAttribute('aria-label')).toBe('Carregando');
    vi.unstubAllGlobals();
  });
});
