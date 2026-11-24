import { HttpErrorResponse } from '@angular/common/http';

/**
 * Normaliza erros do Nest (`message` string | string[] | objeto) em um texto único.
 */
export function mensagemErroApi(
  erro: unknown,
  fallback = 'Não foi possível concluir a operação. Tente novamente.',
): string {
  if (!(erro instanceof HttpErrorResponse)) {
    return fallback;
  }

  const body = erro.error as
    | string
    | { message?: string | string[] | Record<string, unknown>; motivo?: string }
    | null;

  if (typeof body === 'string' && body.trim()) {
    return body.trim();
  }

  if (body && typeof body === 'object') {
    if (typeof body.motivo === 'string' && body.motivo.trim()) {
      return body.motivo.trim();
    }

    const message = body.message;
    if (typeof message === 'string' && message.trim()) {
      return message.trim();
    }
    if (Array.isArray(message)) {
      const partes = message
        .map((item) => (typeof item === 'string' ? item.trim() : ''))
        .filter(Boolean);
      if (partes.length) {
        return partes.join(' ');
      }
    }
  }

  if (erro.status === 0) {
    return 'Falha de comunicação com o servidor. Verifique sua conexão.';
  }

  return fallback;
}
