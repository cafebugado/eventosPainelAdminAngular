import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { throwError } from 'rxjs';
import { EventService } from '../../../core/services/event.service';
import { Eventos } from './eventos';

describe('Eventos', () => {
  it('com a API fora do ar, mostra o erro em vez de "Nenhum evento encontrado" e tenta de novo', async () => {
    TestBed.configureTestingModule({
      imports: [Eventos],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    const load = vi
      .spyOn(TestBed.inject(EventService), 'getEventsPage')
      .mockImplementation(() => throwError(() => ({ status: 0 })));
    const fixture = TestBed.createComponent(Eventos);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('app-load-error')).not.toBeNull();
    expect(el.textContent).not.toContain('Nenhum evento encontrado');

    const calls = load.mock.calls.length;
    el.querySelector<HTMLButtonElement>('app-load-error button')!.click();
    await fixture.whenStable();
    expect(load.mock.calls.length).toBe(calls + 1);
  });

  it('o ícone do motivo da recusa, que recebe foco, não fica escondido do leitor de tela', async () => {
    TestBed.configureTestingModule({
      imports: [Eventos],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    const fixture = TestBed.createComponent(Eventos);
    fixture.detectChanges();
    await fixture.whenStable();
    const rejected = {
      id: 'e-3',
      slug: 'hack-night',
      nome: 'Hack Night',
      data_evento: '10/01/2099',
      horario: '19:00',
      dia_semana: 'Sábado',
      link: 'https://exemplo.test',
      status: 'recusado',
      motivo_recusa: 'Link quebrado',
      created_at: '2026-12-01T10:00:00Z',
      updated_at: '2026-12-01T10:00:00Z',
    };
    TestBed.inject(HttpTestingController)
      .match((req) => req.url.endsWith('/events') && req.params.has('page'))
      .forEach((req) => req.flush({ items: [rejected], total: 1, page: 1, page_size: 12 }));
    await fixture.whenStable();
    fixture.detectChanges();

    const icon = (fixture.nativeElement as HTMLElement).querySelector('.reject-reason-icon');
    expect(icon?.getAttribute('tabindex')).toBe('0');
    expect(icon?.getAttribute('aria-hidden')).toBe('false');
  });
});
