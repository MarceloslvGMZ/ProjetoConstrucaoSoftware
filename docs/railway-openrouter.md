# Railway + OpenRouter (API)

A interpretação de medidas (Calculadora → Assistente de IA) roda **só na API**. O frontend não precisa da chave.

## Variáveis no serviço da API

No Railway → seu serviço da API → **Variables**:

```
OPENROUTER_API_KEY=sk-or-v1-sua-chave
OPENROUTER_MODEL=openrouter/free
OPENROUTER_BASE_URL=https://openrouter.ai/api/v1
OPENROUTER_TIMEOUT_MS=30000
```

Também necessárias para a API em geral:

```
DATABASE_URL=${{Postgres.DATABASE_URL}}
JWT_SECRET=um-segredo-forte
WEB_ORIGIN=https://seu-frontend.vercel.app
```

Cole a chave **sem aspas** e sem espaços extras. Depois clique em **Redeploy**.

## Como saber se funcionou

Nos logs do deploy da API, ao subir:

- `OpenRouter: habilitado` → chave lida
- `OpenRouter: desabilitado (heurístico local)` → variável ausente neste serviço

Ou no log do Nest: `Assistente de IA: OpenRouter ativo (modelo=...)`.

## Docker

O repositório inclui `Dockerfile` e `railway.toml` na raiz. O Railway usa isso para build/start da API. Não é preciso rodar Docker localmente só para configurar a chave.

## Checklist se a IA não responder

1. A variável está no **serviço da API**, não no Postgres/frontend.
2. Redeploy depois de salvar Variables.
3. Modelo `OPENROUTER_MODEL` existe / liberado na conta OpenRouter.
4. Conta OpenRouter com crédito ou modelo free disponível.
