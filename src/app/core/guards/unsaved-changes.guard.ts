import { inject } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';
import { Observable } from 'rxjs';
import { AuthService } from '../services/auth.service';

/** Tela com formulário que pode ter alterações ainda não salvas. */
export interface PendingChanges {
  hasUnsavedChanges(): boolean;
  /**
   * Pergunta se a pessoa quer descartar as alterações; emite `true` para sair.
   * Fica na tela, e não aqui, para o diálogo não entrar no carregamento inicial.
   */
  confirmLeave(): Observable<boolean>;
}

/**
 * Pergunta antes de sair de uma tela com alterações não salvas. Não pergunta
 * depois de salvar ou excluir (a tela deixa de ter alterações) nem quando a
 * sessão acabou: o logout, manual ou por sessão expirada, nunca fica preso aqui.
 */
export const unsavedChangesGuard: CanDeactivateFn<PendingChanges> = (component) => {
  if (!component?.hasUnsavedChanges()) return true;
  if (!inject(AuthService).isAuthenticated()) return true;
  return component.confirmLeave();
};

/**
 * Para `window:beforeunload`: fechar ou recarregar a aba pede confirmação ao
 * navegador só quando há alterações não salvas.
 */
export function warnBeforeUnload(event: BeforeUnloadEvent, component: PendingChanges): void {
  if (!component.hasUnsavedChanges()) return;
  event.preventDefault();
  // Navegadores mais antigos só mostram o aviso com um texto não vazio em returnValue
  // (o texto em si não aparece: o navegador usa a própria mensagem).
  event.returnValue = 'Há alterações não salvas.';
}
