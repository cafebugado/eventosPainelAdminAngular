import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { environment } from '../../../environments/environment';
import { AuthSession } from '../models/auth.model';
import { Role } from '../models/user.model';
import { AuthCallback } from '../../features/auth-callback/auth-callback';
import { Login } from '../../features/login/login';
import { NotificationService } from '../../shared/services/notification.service';
import { authGuard } from './auth.guard';
import { permissionGuard } from './permission.guard';

@Component({ template: 'página' })
class Page {}

const OAUTH_REDIRECT_KEY = 'eventos_admin_oauth_redirect';

const session = (role: Role): AuthSession => ({
  access_token: 'token-falso',
  user: { id: 'u-1', email: 'pessoa@exemplo.test', role },
});

describe('voltar à página depois do login', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: NotificationService, useValue: { showNotification: vi.fn() } },
        provideRouter([
          { path: 'admin', component: Login },
          { path: 'admin/auth/callback', component: AuthCallback },
          {
            path: 'admin/dashboard',
            canActivate: [authGuard],
            children: [
              { path: '', redirectTo: 'eventos', pathMatch: 'full' },
              { path: 'eventos', component: Page },
              { path: 'eventos/:slug/editar', component: Page },
              {
                path: 'usuarios',
                component: Page,
                canActivate: [permissionGuard],
                data: { permission: 'canManageUsers' },
              },
            ],
          },
          { path: 'admin/criar-conta', component: Page },
        ]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  // Depois de entrar, o Login pré-carrega o painel; o teste espera esse carregamento
  // terminar para ele não acontecer depois que o ambiente de teste foi desmontado.
  afterEach(async () => {
    await Promise.all([
      import('../../features/dashboard/dashboard'),
      import('../../features/dashboard/eventos/eventos'),
    ]);
  });

  const url = () => TestBed.inject(Router).url;
  const login = () =>
    harness.fixture.debugElement.query(By.directive(Login)).componentInstance as Login;

  async function signIn(role: Role = 'super_admin') {
    const component = login();
    component.form.setValue({ email: 'pessoa@exemplo.test', password: 'senha-certa' });
    component.onSubmit();
    http.expectOne(`${environment.apiUrl}/auth/login`).flush(session(role));
    await harness.fixture.whenStable();
  }

  it('sem sessão, o login guarda a página que a pessoa tentou abrir', async () => {
    await harness.navigateByUrl('/admin/dashboard/eventos/meetup/editar?aba=2');

    expect(url()).toBe(
      '/admin?redirect=%2Fadmin%2Fdashboard%2Feventos%2Fmeetup%2Feditar%3Faba%3D2',
    );
  });

  it('depois de entrar com email e senha, volta para essa página', async () => {
    await harness.navigateByUrl('/admin/dashboard/eventos/meetup/editar?aba=2');

    await signIn();

    expect(url()).toBe('/admin/dashboard/eventos/meetup/editar?aba=2');
  });

  it('sem página guardada, entra no painel como antes', async () => {
    await harness.navigateByUrl('/admin');

    await signIn();

    expect(url()).toBe('/admin/dashboard/eventos');
  });

  it('a permissão continua valendo: quem não pode ver Usuários cai em Eventos', async () => {
    await harness.navigateByUrl('/admin/dashboard/usuarios');

    await signIn('participante');

    expect(url()).toBe('/admin/dashboard/eventos');
  });

  it.each([
    '//evil.example/admin/dashboard',
    '/\\evil.example',
    'https://evil.example/admin/dashboard',
    'javascript:alert(1)',
    '/admin/criar-conta',
    '/admin/dashboardx',
    '/admin/dashboard/../criar-conta',
    '/admin/dashboard//evil.example',
    '/admin/dashboard/eventos\nx',
  ])('ignora destino fora do painel: %s', async (target) => {
    await harness.navigateByUrl(`/admin?redirect=${encodeURIComponent(target)}`);

    await signIn();

    expect(url()).toBe('/admin/dashboard/eventos');
  });

  describe('GitHub e Google', () => {
    it('guarda a página no sessionStorage antes de sair para o provedor', async () => {
      await harness.navigateByUrl('/admin/dashboard/usuarios');

      login().loginWithGithub();

      expect(sessionStorage.getItem(OAUTH_REDIRECT_KEY)).toBe('/admin/dashboard/usuarios');
      http.expectOne(`${environment.apiUrl}/auth/oauth/github`);
    });

    it('sem página para voltar, não deixa nada guardado de uma tentativa anterior', async () => {
      sessionStorage.setItem(OAUTH_REDIRECT_KEY, '/admin/dashboard/usuarios');
      await harness.navigateByUrl('/admin');

      login().loginWithGoogle();

      expect(sessionStorage.getItem(OAUTH_REDIRECT_KEY)).toBeNull();
      http.expectOne(`${environment.apiUrl}/auth/oauth/google`);
    });

    it('na volta, entra na página guardada e limpa o sessionStorage', async () => {
      sessionStorage.setItem(OAUTH_REDIRECT_KEY, '/admin/dashboard/usuarios');

      await harness.navigateByUrl('/admin/auth/callback?code=abc');
      http.expectOne(`${environment.apiUrl}/auth/oauth/callback`).flush(session('super_admin'));
      await harness.fixture.whenStable();

      expect(url()).toBe('/admin/dashboard/usuarios');
      expect(sessionStorage.getItem(OAUTH_REDIRECT_KEY)).toBeNull();
    });

    it('na volta, ignora destino guardado fora do painel', async () => {
      sessionStorage.setItem(OAUTH_REDIRECT_KEY, '//evil.example');

      await harness.navigateByUrl('/admin/auth/callback?code=abc');
      http.expectOne(`${environment.apiUrl}/auth/oauth/callback`).flush(session('super_admin'));
      await harness.fixture.whenStable();

      expect(url()).toBe('/admin/dashboard/eventos');
      expect(sessionStorage.getItem(OAUTH_REDIRECT_KEY)).toBeNull();
    });

    it('se o provedor falhar, limpa o sessionStorage', async () => {
      sessionStorage.setItem(OAUTH_REDIRECT_KEY, '/admin/dashboard/usuarios');

      await harness.navigateByUrl('/admin/auth/callback?code=abc');
      http
        .expectOne(`${environment.apiUrl}/auth/oauth/callback`)
        .flush({ detail: 'x' }, { status: 400, statusText: 'Bad Request' });
      await harness.fixture.whenStable();

      expect(url()).toBe('/admin');
      expect(sessionStorage.getItem(OAUTH_REDIRECT_KEY)).toBeNull();
    });
  });
});
