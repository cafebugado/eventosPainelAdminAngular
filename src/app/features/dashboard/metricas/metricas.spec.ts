import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { throwError } from 'rxjs';
import { EventService } from '../../../core/services/event.service';
import { Metricas } from './metricas';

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
});
