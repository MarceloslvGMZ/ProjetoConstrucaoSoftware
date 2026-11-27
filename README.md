# Art Decor — monorepo

Monorepo do sistema administrativo **Art Decor — Forro PVC e Drywall** (ForrOS), organizado com **pnpm** e **Turborepo**.

| Pacote | Caminho | Descrição |
|---|---|---|
| `@art-decor/api` | `apps/api` | API NestJS (casos de uso CU01–CU07) |
| `@art-decor/web` | `apps/web` | Frontend Angular (administrativo) |

## Pré-requisitos

- Node.js 18+ (recomendado 22 LTS)
- [pnpm](https://pnpm.io/) 10+
- PostgreSQL acessível via `DATABASE_URL` (para a API)

## Instalação

Na raiz do repositório:

```bash
pnpm install
```

Copie o ambiente da API:

```bash
cp apps/api/.env.example apps/api/.env
```

Ajuste `DATABASE_URL`, `WEB_ORIGIN` (padrão `http://localhost:4200`) e, se quiser, OpenRouter / `JWT_SECRET` em `apps/api/.env`.

## Desenvolvimento

Sobe API e web juntos:

```bash
pnpm dev
```

- Web: http://localhost:4200  
- API: http://localhost:3000  
- Swagger: http://localhost:3000/api  

No desenvolvimento, o Angular chama a API via proxy `/backend` → `http://localhost:3000`.

Só a API:

```bash
pnpm --filter @art-decor/api dev
```

Só o frontend:

```bash
pnpm --filter @art-decor/web dev
```

## Build, lint e testes

```bash
pnpm build
pnpm lint
pnpm test
pnpm test:e2e
```

## API — visão geral

Arquitetura em camadas: Controller → Service → Repository → Model.

Casos de uso:

- **CU01** – Manter Usuário
- **CU02** – Autenticar Usuário
- **CU03** – Manter Produto
- **CU04** – Manter Estoque
- **CU05** – Cálculo de Materiais
- **CU06** – Emitir Orçamento
- **CU07** – Manter Agenda

Persistência: **PostgreSQL** via TypeORM (`DATABASE_URL`).

### Seed do administrador inicial

Ao iniciar, se não houver usuários, a API cria:

```json
{
  "nome": "admin",
  "email": "admin@forros.com",
  "senha": "123456",
  "funcao": "Administrador"
}
```

### Autenticar (CU02)

```json
{
  "email": "admin@forros.com",
  "senha": "123456",
  "lembrarAcesso": false
}
```

No Swagger: `POST /auth/login` → **Authorize** com o `accessToken`.

### Assistente de medidas (CU05)

A interpretação por IA usa **somente** OpenRouter (`OPENROUTER_API_KEY` obrigatória). Sem a chave, a aba Assistente de IA responde indisponível — use o Cálculo Manual. Diagnóstico:

```bash
pnpm --filter @art-decor/api exec node scripts/probe-openrouter-medidas.mjs
```

## Deploy da API no Railway

O `railway.toml` usa **Nixpacks** (sem depender de contexto Docker). No serviço da API:

- **Root Directory**: deixe **vazio** (raiz do monorepo). Não use `apps/api` — isso causa `"/apps/api": not found`.

1. Crie (ou use) um **serviço** da API apontando para este repositório (raiz).
2. Em **Variables** do serviço da API (não do Postgres e não do frontend), defina:

| Variável | Obrigatória | Exemplo |
|---|---|---|
| `DATABASE_URL` | sim | `${{Postgres.DATABASE_URL}}` |
| `JWT_SECRET` | sim (produção) | segredo longo |
| `WEB_ORIGIN` | sim | URL do frontend (Vercel etc.) |
| `OPENROUTER_API_KEY` | para IA | `sk-or-v1-...` (sem aspas) |
| `OPENROUTER_MODEL` | não | `openrouter/free` |
| `OPENROUTER_BASE_URL` | não | `https://openrouter.ai/api/v1` |
| `OPENROUTER_TIMEOUT_MS` | não | `30000` |
| `TYPEORM_SYNC` | não | `true` |

3. Faça **Redeploy** do serviço da API.
4. Nos logs de subida, confira `OpenRouter: habilitado`. Se aparecer `desabilitado`, a chave não está no serviço certo ou o deploy não leu a variável.

A chave fica só no backend. O Angular chama a API; a API chama o OpenRouter.

## Estrutura

```
/
├── apps/
│   ├── api/          # NestJS
│   └── web/          # Angular
├── docs/
├── package.json
├── pnpm-workspace.yaml
└── turbo.json
```

## Plano de frontend

Ver `docs/plano-implementacao-frontend.md`.
