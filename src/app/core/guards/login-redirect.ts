/** Parâmetro do login com a página que a pessoa tentou abrir. */
export const REDIRECT_PARAM = 'redirect';

/** Para onde vai quem entra sem página guardada. */
export const DEFAULT_AFTER_LOGIN = '/admin/dashboard';

const OAUTH_REDIRECT_KEY = 'eventos_admin_oauth_redirect';

/**
 * Só aceita caminhos internos do painel. Recusa outro site, `//host`, `/\host`,
 * `..` e qualquer coisa fora de `/admin/dashboard`.
 */
export function safeRedirect(url: unknown): string | null {
  if (typeof url !== 'string') return null;
  if (!/^\/admin\/dashboard(?:[/?#]|$)/.test(url)) return null;
  if (/\\|\/\/|(?:^|\/)\.\.?(?:[/?#]|$)/.test(url)) return null;
  // Caractere de controle (como tab ou quebra de linha) nunca faz parte de um caminho válido.
  if ([...url].some((char) => char.charCodeAt(0) < 0x20)) return null;
  return url;
}

/** GitHub e Google saem do site: a página a voltar fica no sessionStorage até o callback. */
export function rememberOAuthRedirect(url: unknown): void {
  const target = safeRedirect(url);
  if (target) sessionStorage.setItem(OAUTH_REDIRECT_KEY, target);
  else sessionStorage.removeItem(OAUTH_REDIRECT_KEY);
}

/** Lê e apaga a página guardada para o login com GitHub ou Google. */
export function consumeOAuthRedirect(): string | null {
  const target = safeRedirect(sessionStorage.getItem(OAUTH_REDIRECT_KEY));
  sessionStorage.removeItem(OAUTH_REDIRECT_KEY);
  return target;
}
