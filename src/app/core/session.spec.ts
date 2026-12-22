import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { Router, provideRouter } from '@angular/router';
import { environment } from '../../environments/environment';
import { NotificationService } from '../shared/services/notification.service';
import { authInterceptor } from './interceptors/auth.interceptor';
import { errorInterceptor } from './interceptors/error.interceptor';
import { AuthSession } from './models/auth.model';
import { EventoPage } from './models/evento.model';
import { AuthService } from './services/auth.service';
import { withRetry } from './http/api-client';
import { CommunityService } from './services/community.service';
import { ContributorService } from './services/contributor.service';
import { EventService } from './services/event.service';
import { GalleryService } from './services/gallery.service';
import { ProfileService } from './services/profile.service';
import { TagService } from './services/tag.service';

const API = environment.apiUrl;
const SESSION_KEY = 'eventos_admin_session';
const EXPIRED = 'Sessão expirada. Faça login novamente.';

function sessionFor(id: string): AuthSession {
  return { access_token: `token-${id}`, user: { id, email: `${id}@exemplo.test`, role: 'super_admin' } };
}

const myEventsPage: EventoPage = {
  items: [
    {
      id: 'e-1',
      nome: 'Evento da pessoa A',
      data_evento: '30/12/2026',
      horario: '19:00',
      dia_semana: 'Quarta',
      link: 'https://exemplo.test',
      status: 'publicado',
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
    },
  ],
  total: 1,
  page: 1,
  page_size: 10,
};

describe('sessão e login', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let auth: AuthService;
  let navigate: ReturnType<typeof vi.spyOn>;
  const showNotification = vi.fn();

  function setup(session: AuthSession | null): void {
    localStorage.clear();
    if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    showNotification.mockReset();

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor, errorInterceptor])),
        provideHttpClientTesting(),
        { provide: NotificationService, useValue: { showNotification } },
      ],
    });
    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  }

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  function expiredShown(): boolean {
    return showNotification.mock.calls.some(([message]) => message === EXPIRED);
  }

  describe('troca de senha', () => {
    it('errar a senha atual não desloga', () => {
      setup(sessionFor('a'));

      auth.updatePassword('errada', 'nova-senha').subscribe({ error: () => undefined });
      httpMock
        .expectOne(`${API}/auth/update-password`)
        .flush({ detail: 'Senha atual incorreta' }, { status: 401, statusText: 'Unauthorized' });

      expect(auth.isAuthenticated()).toBe(true);
      // O diálogo marca o campo; o aviso genérico não aparece por cima.
      expect(showNotification).not.toHaveBeenCalled();
      expect(navigate).not.toHaveBeenCalled();
    });

    it.each(['Senha atual incorreta.', ' senha atual incorreta '])(
      'aceita variação de pontuação e caixa no detail (%s)',
      (detail) => {
        setup(sessionFor('a'));

        auth.updatePassword('errada', 'nova-senha').subscribe({ error: () => undefined });
        httpMock.expectOne(`${API}/auth/update-password`).flush({ detail }, { status: 401, statusText: 'Unauthorized' });

        expect(auth.isAuthenticated()).toBe(true);
      },
    );

    it('token vencido durante a troca de senha desloga', () => {
      setup(sessionFor('a'));

      auth.updatePassword('certa', 'nova-senha').subscribe({ error: () => undefined });
      httpMock
        .expectOne(`${API}/auth/update-password`)
        .flush({ detail: 'Token inválido ou expirado' }, { status: 401, statusText: 'Unauthorized' });

      expect(auth.isAuthenticated()).toBe(false);
      expect(expiredShown()).toBe(true);
      expect(navigate).toHaveBeenCalledWith(['/admin']);
    });
  });

  describe('login', () => {
    it('credencial errada com uma sessão ainda guardada não mostra "Sessão expirada"', () => {
      setup(sessionFor('a'));

      auth.signIn('a@exemplo.test', 'errada').subscribe({ error: () => undefined });
      httpMock
        .expectOne(`${API}/auth/login`)
        .flush({ detail: 'Credenciais invalidas' }, { status: 401, statusText: 'Unauthorized' });

      expect(expiredShown()).toBe(false);
    });

    it('aceita uma sessão guardada sem usuário', () => {
      setup({ access_token: 'antigo' } as AuthSession);

      auth.signIn('b@exemplo.test', 'senha-certa').subscribe();
      httpMock.expectOne(`${API}/auth/login`).flush(sessionFor('b'));

      expect(auth.currentUser()?.id).toBe('b');
    });

    it.each(['Credenciais invalidas', 'Invalid login credentials'])(
      'credenciais erradas (%s) não mostram "Sessão expirada" nem redirecionam',
      (detail) => {
        setup(null);

        auth.signIn('pessoa@exemplo.test', 'errada').subscribe({ error: () => undefined });
        httpMock.expectOne(`${API}/auth/login`).flush({ detail }, { status: 401, statusText: 'Unauthorized' });

        expect(expiredShown()).toBe(false);
        expect(navigate).not.toHaveBeenCalled();
      },
    );
  });

  describe('sessão expirada', () => {
    it('fecha os diálogos abertos', async () => {
      setup(sessionFor('a'));
      const closeAll = vi.spyOn(TestBed.inject(MatDialog), 'closeAll');

      http.get(`${API}/tags`).subscribe({ error: () => undefined });
      httpMock.expectOne(`${API}/tags`).flush({ detail: 'Not authenticated' }, { status: 401, statusText: 'Unauthorized' });

      await vi.waitFor(() => expect(closeAll).toHaveBeenCalled());
    });

    it('401 atrasado com o token da sessão anterior não desloga quem entrou depois', () => {
      setup(sessionFor('a'));
      http.get(`${API}/tags`).subscribe({ error: () => undefined });
      const late = httpMock.expectOne(`${API}/tags`);

      auth.signOut().subscribe();
      auth.signIn('b@exemplo.test', 'senha-certa').subscribe();
      httpMock.expectOne(`${API}/auth/login`).flush(sessionFor('b'));
      late.flush({ detail: 'Not authenticated' }, { status: 401, statusText: 'Unauthorized' });

      expect(auth.currentUser()?.id).toBe('b');
      expect(expiredShown()).toBe(false);
    });

    it('ao salvar um evento, desloga mesmo com SKIP_ERROR_NOTIFICATION', () => {
      setup(sessionFor('a'));
      const eventService = TestBed.inject(EventService);

      eventService.createEvent(myEventsPage.items[0]).subscribe({ error: () => undefined });
      httpMock.expectOne(`${API}/events`).flush({ detail: 'Token expirado' }, { status: 401, statusText: 'Unauthorized' });

      expect(auth.isAuthenticated()).toBe(false);
      expect(expiredShown()).toBe(true);
      expect(navigate).toHaveBeenCalledWith(['/admin']);
    });

    it('várias requisições com 401 juntas mostram só "Sessão expirada"', () => {
      setup(sessionFor('a'));

      http.get(`${API}/tags`).subscribe({ error: () => undefined });
      http.get(`${API}/communities`).subscribe({ error: () => undefined });
      const [first, second] = [httpMock.expectOne(`${API}/tags`), httpMock.expectOne(`${API}/communities`)];
      first.flush({ detail: 'Not authenticated' }, { status: 401, statusText: 'Unauthorized' });
      second.flush({ detail: 'Not authenticated' }, { status: 401, statusText: 'Unauthorized' });

      expect(showNotification.mock.calls).toEqual([[EXPIRED, 'error']]);
    });

    it('não repete a requisição depois de um 401', async () => {
      setup(sessionFor('a'));

      withRetry(http.get(`${API}/tags`), { delayMs: 1 }).subscribe({ error: () => undefined });
      httpMock.expectOne(`${API}/tags`).flush({ detail: 'Not authenticated' }, { status: 401, statusText: 'Unauthorized' });
      await new Promise((resolve) => setTimeout(resolve, 20));

      httpMock.expectNone(`${API}/tags`);
      expect(showNotification.mock.calls).toEqual([[EXPIRED, 'error']]);
    });

    it('401 de serviço externo não desloga', () => {
      setup(sessionFor('a'));

      http.get('https://api.github.com/repos/x').subscribe({ error: () => undefined });
      httpMock
        .expectOne('https://api.github.com/repos/x')
        .flush({ message: 'Bad credentials' }, { status: 401, statusText: 'Unauthorized' });

      expect(auth.isAuthenticated()).toBe(true);
      expect(expiredShown()).toBe(false);
    });
  });

  describe('dados em memória', () => {
    function loadMyEvents(eventService: EventService): void {
      eventService.getEventsPage({ page: 1, pageSize: 10, mine: true }).subscribe();
      httpMock.expectOne((req) => req.url === `${API}/events` && req.params.get('mine') === 'true').flush(myEventsPage);
    }

    function fillCaches(): void {
      TestBed.inject(ProfileService).profile.set({ user_id: 'a', nome: 'Pessoa A' } as never);
      TestBed.inject(GalleryService).albums.set([{ id: 'al-1' } as never]);
      TestBed.inject(CommunityService).communities.set([{ id: 'c-1' } as never]);
      TestBed.inject(ContributorService).contributors.set([{ id: 'ct-1' } as never]);
      TestBed.inject(TagService).tags.set([{ id: 't-1' } as never]);
    }

    function expectCachesEmpty(eventService: EventService): void {
      expect(eventService.pagedEvents()).toEqual([]);
      expect(eventService.events()).toEqual([]);
      expect(eventService.eventsTotal()).toBe(0);
      expect(TestBed.inject(ProfileService).profile()).toBeNull();
      expect(TestBed.inject(GalleryService).albums()).toEqual([]);
      expect(TestBed.inject(CommunityService).communities()).toEqual([]);
      expect(TestBed.inject(ContributorService).contributors()).toEqual([]);
      expect(TestBed.inject(TagService).tags()).toEqual([]);
    }

    it('o logout manual apaga "Meus eventos" e os outros dados', () => {
      setup(sessionFor('a'));
      const eventService = TestBed.inject(EventService);
      loadMyEvents(eventService);
      fillCaches();

      auth.signOut().subscribe();

      expectCachesEmpty(eventService);
      // A página de "Meus eventos" não pode sair do cache para a próxima pessoa.
      eventService.getEventsPage({ page: 1, pageSize: 10, mine: true }).subscribe();
      httpMock.expectOne((req) => req.url === `${API}/events`).flush({ ...myEventsPage, items: [], total: 0 });
    });

    it('o logout por 401 apaga os dados', () => {
      setup(sessionFor('a'));
      const eventService = TestBed.inject(EventService);
      loadMyEvents(eventService);
      fillCaches();

      http.get(`${API}/tags`).subscribe({ error: () => undefined });
      httpMock.expectOne(`${API}/tags`).flush({ detail: 'Token expirado' }, { status: 401, statusText: 'Unauthorized' });

      expectCachesEmpty(eventService);
    });

    it('resposta que chega depois do logout não repõe os dados da pessoa anterior', () => {
      setup(sessionFor('a'));
      const eventService = TestBed.inject(EventService);
      eventService.getEventsPage({ page: 1, pageSize: 10, mine: true }).subscribe();
      const pending = httpMock.expectOne((req) => req.url === `${API}/events`);

      auth.signOut().subscribe();
      pending.flush(myEventsPage);

      expect(eventService.pagedEvents()).toEqual([]);
      eventService.getEventsPage({ page: 1, pageSize: 10, mine: true }).subscribe();
      httpMock.expectOne((req) => req.url === `${API}/events`).flush({ ...myEventsPage, items: [], total: 0 });
    });

    it('perfil que chega depois do logout não volta para a memória', () => {
      setup(sessionFor('a'));
      const profileService = TestBed.inject(ProfileService);
      profileService.getMyProfile().subscribe();
      const pending = httpMock.expectOne(`${API}/users/me/profile`);

      auth.signOut().subscribe();
      pending.flush({ user_id: 'a', nome: 'Pessoa A' });

      expect(profileService.profile()).toBeNull();
    });

    it('entrar com outra pessoa na mesma aba apaga os dados da anterior', () => {
      setup(sessionFor('a'));
      const eventService = TestBed.inject(EventService);
      loadMyEvents(eventService);
      fillCaches();

      auth.signIn('b@exemplo.test', 'senha-certa').subscribe();
      httpMock.expectOne(`${API}/auth/login`).flush(sessionFor('b'));

      expectCachesEmpty(eventService);
    });
  });
});
