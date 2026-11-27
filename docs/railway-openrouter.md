# Railway + OpenRouter (API)

A interpretação de medidas (Calculadora → Assistente de IA) roda **só na API**. O frontend não precisa da chave.

## Configuração do serviço (importante)

No Railway → serviço da API → **Settings**:

- **Root Directory**: deixe **vazio** (raiz do monorepo).  
  Se estiver `apps/api`, o build quebra com `"/apps/api": not found`.
- O deploy usa **Nixpacks** (`railway.toml`), não depende de Docker no seu PC.

## Variáveis no serviço da API

No Railway → serviço da API → **Variables**:

```
OPENROUTER_API_KEY=sk-or-v1-sua-chave
OPENROUTER_MODEL=openrouter/free
OPENROUTER_BASE_URL=https://openrouter.ai/api/v1
OPENROUTER_TIMEOUT_MS=30000
```

Também necessárias:

```
DATABASE_URL=${{Postgres.DATABASE_URL}}
JWT_SECRET=um-segredo-forte
WEB_ORIGIN=https://seu-frontend.vercel.app
```

Cole a chave **sem aspas**. Depois **Redeploy**.

## Como saber se funcionou

Nos logs ao subir:

- `OpenRouter: habilitado` → chave lida
- `OpenRouter: desabilitado (heurístico local)` → variável ausente neste serviço

## Erro `"/apps/api": not found` no build Docker

Causa típica: Root Directory = `apps/api` com Dockerfile da raiz.  
Correção: Root Directory vazio + redeploy (config atual usa Nixpacks).

## Checklist se a IA não responder

1. Variável no **serviço da API**, não no Postgres/frontend.
2. Redeploy depois de salvar Variables.
3. Modelo liberado na conta OpenRouter.
4. Conta com crédito ou modelo free disponível.
