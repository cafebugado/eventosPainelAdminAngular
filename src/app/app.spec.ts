import { TestBed } from '@angular/core/testing';
import { App } from './app';

describe('App', () => {
  afterEach(() => vi.unstubAllGlobals());

  beforeEach(async () => {
    // O jsdom não tem matchMedia; aqui o sistema está no tema claro.
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: false }));
    await TestBed.configureTestingModule({
      imports: [App],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  describe('tema salvo', () => {
    afterEach(() => {
      localStorage.removeItem('eventos_admin_theme');
      document.body.classList.remove('dark-theme');
      document.body.style.colorScheme = '';
    });

    // O login abre fora do dashboard; o tema escolhido tem de valer ali também.
    it('aplica o tema escuro salvo assim que o app abre, em qualquer tela', async () => {
      localStorage.setItem('eventos_admin_theme', 'dark');
      const fixture = TestBed.createComponent(App);
      await fixture.whenStable();

      expect(document.body.classList.contains('dark-theme')).toBe(true);
      expect(document.body.style.colorScheme).toBe('dark');
    });

    it('aplica o tema claro salvo mesmo com o sistema no escuro', async () => {
      localStorage.setItem('eventos_admin_theme', 'light');
      vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true }));
      const fixture = TestBed.createComponent(App);
      await fixture.whenStable();

      expect(document.body.classList.contains('dark-theme')).toBe(false);
      expect(document.body.style.colorScheme).toBe('light');
    });
  });
});
