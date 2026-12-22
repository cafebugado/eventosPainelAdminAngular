import { Observable } from 'rxjs';
import { retry, throwError, timer } from 'rxjs';

export interface RetryOptions {
  context?: string;
  maxRetries?: number;
  delayMs?: number;
}

/**
 * Aplica retry com backoff simples a uma chamada HTTP, só para falhas que podem
 * passar sozinhas: rede e 5xx.
 * Equivalente ao `withRetry(fn, { context })` do projeto original.
 */
export function withRetry<T>(source: Observable<T>, options: RetryOptions = {}): Observable<T> {
  const { maxRetries = 2, delayMs = 500 } = options;

  return source.pipe(
    retry({
      count: maxRetries,
      // Só vale repetir falha de rede (status 0) e erro do servidor (5xx).
      // 4xx (401, 403, 404, 422...) dá o mesmo resultado na próxima tentativa.
      delay: (error, retryCount) =>
        isTransient(error) ? timer(delayMs * retryCount) : throwError(() => error),
    }),
  );
}

function isTransient(error: unknown): boolean {
  const status = (error as { status?: unknown } | null)?.status;
  return status === 0 || (typeof status === 'number' && status >= 500);
}
