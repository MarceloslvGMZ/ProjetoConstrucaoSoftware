import { environment } from '../../environments/environment';

/** Base URL da API (proxy `/backend` em dev; absoluta em produção). */
export function apiUrl(path: string): string {
  const base = environment.apiBaseUrl.replace(/\/$/, '');
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${base}${normalized}`;
}
