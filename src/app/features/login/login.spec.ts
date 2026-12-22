import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../environments/environment';
import { authInterceptor } from '../../core/interceptors/auth.interceptor';
import { errorInterceptor } from '../../core/interceptors/error.interceptor';
import { NotificationService } from '../../shared/services/notification.service';
import { Login } from './login';

describe('Login', () => {
  let httpMock: HttpTestingController;
  const showNotification = vi.fn();

  beforeEach(() => {
    localStorage.clear();
    showNotification.mockReset();
    TestBed.configureTestingModule({
      imports: [Login],
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor, errorInterceptor])),
        provideHttpClientTesting(),
        { provide: NotificationService, useValue: { showNotification } },
      ],
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  function submitWith(detail: string): Login {
    const component = TestBed.createComponent(Login).componentInstance;
    component.form.setValue({ email: 'pessoa@exemplo.test', password: 'senha-errada' });
    component.onSubmit();
    httpMock
      .expectOne(`${environment.apiUrl}/auth/login`)
      .flush({ detail }, { status: 401, statusText: 'Unauthorized' });
    return component;
  }

  it.each(['Credenciais invalidas', 'Invalid login credentials'])(
    'mostra "Email ou senha incorretos" para "%s", sem aviso extra',
    (detail) => {
      const component = submitWith(detail);

      expect(component.errorMessage()).toBe('Email ou senha incorretos');
      expect(showNotification).not.toHaveBeenCalled();
    },
  );
});
