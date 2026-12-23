import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { EventoPageFilters, EventoRead } from '../models/evento.model';
import { EventService } from './event.service';
import { SessionDataService } from './session-data.service';

const event = (id: string, nome: string) =>
  ({ id, nome, status: 'publicado', data_evento: '10/01/2099' }) as EventoRead;
const PAGE: EventoPageFilters = { page: 1, pageSize: 20 };

describe('EventService', () => {
  let service: EventService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(EventService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function loadPage(filters: EventoPageFilters, items = [event('e-1', 'Meetup Angular')]) {
    service.getEventsPage(filters).subscribe();
    http
      .expectOne((req) => req.url === `${environment.apiUrl}/events` && req.params.has('page'))
      .flush({ items, total: items.length, page: filters.page, page_size: filters.pageSize });
  }

  describe('cache de páginas', () => {
    it('a mesma página com os mesmos filtros não vai de novo à API', () => {
      loadPage(PAGE);

      service.getEventsPage(PAGE).subscribe();

      http.expectNone(() => true);
      expect(service.pagedEvents()).toHaveLength(1);
    });

    it('busca com espaços ou maiúsculas usa a mesma página guardada', () => {
      loadPage({ ...PAGE, search: 'angular' });

      service.getEventsPage({ ...PAGE, search: '  Angular ' }).subscribe();

      http.expectNone(() => true);
    });

    it('outra página ou outro filtro vai à API', () => {
      loadPage(PAGE);

      loadPage({ ...PAGE, page: 2 });
      loadPage({ ...PAGE, status: 'em_analise' });
    });

    it('salvar ou excluir um evento invalida o cache', () => {
      loadPage(PAGE);
      service.upsertLocal(event('e-2', 'Workshop de CSS'));
      loadPage(PAGE);

      service.removeLocal('e-2');
      loadPage(PAGE);
    });

    it('o logout apaga o cache', () => {
      loadPage(PAGE);

      TestBed.inject(SessionDataService).clear();

      expect(service.pagedEvents()).toEqual([]);
      loadPage(PAGE);
    });
  });

  describe('lista em memória', () => {
    it('um evento criado ou alterado entra na lista sem baixá-la de novo', () => {
      service.getEvents().subscribe();
      http
        .expectOne(`${environment.apiUrl}/events`)
        .flush([event('e-1', 'Meetup Angular'), event('e-2', 'Workshop de CSS')]);

      service.upsertLocal(event('e-3', 'Hack Night'));
      service.upsertLocal(event('e-1', 'Meetup Angular SP'));

      expect(service.events().map((e) => e.nome)).toEqual([
        'Hack Night',
        'Meetup Angular SP',
        'Workshop de CSS',
      ]);
      http.expectNone(`${environment.apiUrl}/events`);
    });
  });
});
