import { HttpClient, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { withRetry } from './api-client';

describe('withRetry', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  const wait = () => new Promise((resolve) => setTimeout(resolve, 10));

  it.each([400, 401, 403, 404, 409, 422])('não repete erro %i', async (status) => {
    withRetry(http.get('/x'), { delayMs: 1 }).subscribe({ error: () => undefined });
    httpMock.expectOne('/x').flush(null, { status, statusText: 'Erro' });
    await wait();

    httpMock.expectNone('/x');
  });

  it.each([500, 502, 503])('repete erro %i', async (status) => {
    withRetry(http.get('/x'), { delayMs: 1, maxRetries: 1 }).subscribe({ error: () => undefined });
    httpMock.expectOne('/x').flush(null, { status, statusText: 'Erro' });
    await wait();

    httpMock.expectOne('/x').flush(null, { status, statusText: 'Erro' });
  });

  it('repete falha de rede', async () => {
    withRetry(http.get('/x'), { delayMs: 1, maxRetries: 1 }).subscribe({ error: () => undefined });
    httpMock.expectOne('/x').error(new ProgressEvent('error'));
    await wait();

    httpMock.expectOne('/x').error(new ProgressEvent('error'));
  });
});
