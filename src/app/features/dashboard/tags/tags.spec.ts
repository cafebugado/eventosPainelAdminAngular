import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { throwError } from 'rxjs';
import { TagService } from '../../../core/services/tag.service';
import { Tags } from './tags';

describe('Tags', () => {
  it('com a API fora do ar, mostra o erro em vez de "Nenhuma tag cadastrada" e tenta de novo', async () => {
    TestBed.configureTestingModule({
      imports: [Tags],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    const load = vi
      .spyOn(TestBed.inject(TagService), 'getTags')
      .mockImplementation(() => throwError(() => ({ status: 0 })));
    const fixture = TestBed.createComponent(Tags);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('app-load-error')).not.toBeNull();
    expect(el.textContent).not.toContain('Nenhuma tag cadastrada');

    const calls = load.mock.calls.length;
    el.querySelector<HTMLButtonElement>('app-load-error button')!.click();
    await fixture.whenStable();
    expect(load.mock.calls.length).toBe(calls + 1);
  });
});
