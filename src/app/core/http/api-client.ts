import { Observable } from 'rxjs';
import { retry, throwError, timer } from 'rxjs';

export interface RetryOptions {
  context?: string;
  maxRetries?: number;
  delayMs?: number;
}

/**
 * Aplica retry com backoff simples a uma chamada HTTP.
 * Equivalente ao `withRetry(fn, { context })` do projeto original.
 */
export function withRetry<T>(source: Observable<T>, options: RetryOptions = {}): Observable<T> {
  const { maxRetries = 2, delayMs = 500 } = options;

  return source.pipe(
    retry({
      count: maxRetries,
      // 401 não melhora repetindo: a sessão acabou e o interceptor já tratou.
      delay: (error, retryCount) =>
        error?.status === 401 ? throwError(() => error) : timer(delayMs * retryCount),
    }),
  );
}
