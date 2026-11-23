# Art Decor — monorepo

Monorepo do sistema administrativo **Art Decor — Forro PVC e Drywall** (ForrOS), organizado com **pnpm** e **Turborepo**.

| Pacote | Caminho | Descrição |
|---|---|---|
| `@art-decor/api` | `apps/api` | API NestJS (casos de uso CU01–CU07) |
| `@art-decor/web` | `apps/web` | Frontend Angular (a partir da Fase 2) |

## Pré-requisitos

- Node.js 18+ (recomendado 22 LTS)
- [pnpm](https://pnpm.io/) 10+
- PostgreSQL acessível via `DATABASE_URL`

## Instalação

Na raiz do repositório:

```bash
pnpm install
```

Copie o ambiente da API:

```bash
cp apps/api/.env.example apps/api/.env
```

Ajuste `DATABASE_URL` (e, se quiser, `OPENROUTER_API_KEY` / `JWT_SECRET`) em `apps/api/.env`.

## Desenvolvimento

Sobe todos os apps com script `dev` (hoje só a API):

```bash
pnpm dev
```

Só a API:

```bash
pnpm --filter @art-decor/api dev
```

Com a API no ar:

- Aplicação: http://localhost:3000
- Swagger: http://localhost:3000/api

## Build, lint e testes

```bash
pnpm build
pnpm lint
pnpm test
pnpm test:e2e
```

Somente a API:

```bash
pnpm --filter @art-decor/api test
pnpm --filter @art-decor/api build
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

### Regras de autenticação

- Senha comparada com hash (nunca texto puro)
- Mensagem genérica: `E-mail ou Senha inválidos`
- Após **5** tentativas incorretas → bloqueio de **15 minutos**
- Funções: `Administrador`, `Vendas`, `Instalacao`
- Situações: `Ativo`, `Inativo`

### Assistente de medidas (CU05)

Sem `OPENROUTER_API_KEY`, a API usa o interpretador heurístico local. Com a chave, usa OpenRouter (`OPENROUTER_MODEL`, `OPENROUTER_BASE_URL`, `OPENROUTER_TIMEOUT_MS`).

## Estrutura

```
/
├── apps/
│   ├── api/          # NestJS
│   └── web/          # Angular (Fase 2)
├── docs/
├── package.json      # workspace + turbo
├── pnpm-workspace.yaml
└── turbo.json
```

## Plano de frontend

Ver `docs/plano-implementacao-frontend.md`.
