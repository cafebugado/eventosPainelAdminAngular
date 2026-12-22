import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideNativeDateAdapter } from '@angular/material/core';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { EventService } from '../../../../core/services/event.service';
import { TagService } from '../../../../core/services/tag.service';
import { EventForm } from './event-form';

describe('EventForm (edição)', () => {
  it('se o evento não carrega, mostra o erro em vez de girar para sempre e tenta de novo', () => {
    TestBed.configureTestingModule({
      imports: [EventForm],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideNativeDateAdapter(),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ slug: 'meetup-angular' }) } },
        },
      ],
    });
    vi.spyOn(TestBed.inject(TagService), 'getTags').mockReturnValue(of([]));
    const load = vi
      .spyOn(TestBed.inject(EventService), 'getEventBySlugOrId')
      .mockImplementation(() => throwError(() => ({ status: 0 })));
    const fixture = TestBed.createComponent(EventForm);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('mat-spinner')).toBeNull();
    expect(el.querySelector('app-load-error')).not.toBeNull();
    expect(el.querySelector('form')).toBeNull();

    el.querySelector<HTMLButtonElement>('app-load-error button')!.click();
    expect(load).toHaveBeenCalledTimes(2);
  });
});
