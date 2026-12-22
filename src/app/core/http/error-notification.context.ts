import { HttpContextToken } from '@angular/common/http';

/** Não mostra o aviso genérico de erro: a tela trata a mensagem. Não afeta o logout por sessão expirada. */
export const SKIP_ERROR_NOTIFICATION = new HttpContextToken<boolean>(() => false);

/**
 * Diz se um 401 desta requisição é erro de credencial (por exemplo, senha atual
 * errada) e não sessão expirada. Recebe o `detail` da resposta da API.
 */
export const IS_CREDENTIAL_ERROR = new HttpContextToken<(detail: unknown) => boolean>(() => () => false);
