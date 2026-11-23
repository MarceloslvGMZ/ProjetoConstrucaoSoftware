/**
 * Configuração do provedor OpenRouter (CU05 – Assistente de IA).
 * Valores vêm de variáveis de ambiente (.env). Deixe a chave vazia até configurar.
 */
export interface OpenRouterConfig {
  apiKey: string;
  model: string;
  baseUrl: string;
  timeoutMs: number;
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

  return {
    apiKey,
    model: model || 'openrouter/free',
    baseUrl: baseUrl || 'https://openrouter.ai/api/v1',
    timeoutMs,
    habilitado: apiKey.length > 0,
  };
}
