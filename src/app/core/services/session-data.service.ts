import { Injectable } from '@angular/core';

/**
 * Apaga os dados guardados em memória quando a sessão termina ou muda de pessoa.
 * Cada service com estado registra aqui a própria limpeza; o AuthService chama
 * `clear()`. Não depende de nenhum outro service, para não criar ciclo.
 */
@Injectable({ providedIn: 'root' })
export class SessionDataService {
  private readonly cleaners = new Set<() => void>();

  register(clear: () => void): void {
    this.cleaners.add(clear);
  }

  clear(): void {
    this.cleaners.forEach((clear) => clear());
  }
}
