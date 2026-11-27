/**
 * Configuração do provedor OpenRouter (CU05 – Assistente de IA).
 * Valores vêm de variáveis de ambiente (apps/api/.env local ou Variables no Railway).
 * Sem OPENROUTER_API_KEY a interpretação por IA fica indisponível (use Cálculo Manual).
 */
export interface OpenRouterConfig {
  apiKey: string;
  model: string;
  baseUrl: string;
  timeoutMs: number;
  httpReferer: string;
  appTitle: string;
  /** True quando há chave configurada e o provedor remoto deve ser usado. */
  habilitado: boolean;
}

export function carregarOpenRouterConfig(
  env: NodeJS.ProcessEnv = process.env,
): OpenRouterConfig {
  const apiKey = (env.OPENROUTER_API_KEY ?? '').trim();
  const model = (env.OPENROUTER_MODEL ?? 'openrouter/free').trim();
  const baseUrl = (env.OPENROUTER_BASE_URL ?? 'https://openrouter.ai/api/v1')
    .trim()
    .replace(/\/$/, '');
  const timeoutRaw = Number(env.OPENROUTER_TIMEOUT_MS ?? 30000);
  const timeoutMs =
    Number.isFinite(timeoutRaw) && timeoutRaw > 0 ? timeoutRaw : 30000;

  const webOrigin = (env.WEB_ORIGIN ?? '')
    .split(',')
    .map((o) => o.trim())
    .find(Boolean);
  const httpReferer = (
    env.OPENROUTER_HTTP_REFERER ??
    webOrigin ??
    'https://forros.local'
  ).trim();

  return {
    apiKey,
    model: model || 'openrouter/free',
    baseUrl: baseUrl || 'https://openrouter.ai/api/v1',
    timeoutMs,
    httpReferer,
    appTitle: (env.OPENROUTER_APP_TITLE ?? 'Art Decor ForrOS').trim(),
    habilitado: apiKey.length > 0,
  };
}
