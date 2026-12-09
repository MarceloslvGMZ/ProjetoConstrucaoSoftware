# Art Decor — ForrOS

Sistema administrativo da **Art Decor — Forro PVC e Drywall**. Cobre o ciclo da operação: usuários e acesso, catálogo de materiais, estoque por lote, cálculo de materiais (manual ou com assistente de IA), orçamentos e agenda de serviços.

O repositório é um **monorepo** com **pnpm** e **Turborepo**.

| Pacote | Caminho | Stack | Papel |
|---|---|---|---|
| `@art-decor/api` | `apps/api` | NestJS 11, TypeORM, PostgreSQL | API REST (casos de uso CU01–CU07 e indicadores) |
| `@art-decor/web` | `apps/web` | Angular 20 | Painel administrativo |

## O que o sistema faz

| Caso de uso | Módulo | Quem usa | O que entrega |
|---|---|---|---|
| CU01 | Usuários | Administrador | Cadastro, consulta, alteração e inativação de usuários |
| CU02 | Autenticação | Todos | Login com e-mail e senha; JWT; bloqueio após 5 tentativas inválidas |
| CU03 | Produtos | Consulta: todos autenticados. Escrita: Administrador e Vendas | Catálogo (código, categoria, unidade, preço, coeficiente de consumo), situação ativo/inativo e log de auditoria |
| CU04 | Estoque | Todos autenticados | Saldo por produto e por lote, entrada, saída, ajuste com justificativa e histórico de movimentações |
| CU05 | Calculadora | Administrador e Vendas | Estimativa de materiais e valor a partir de medidas manuais ou de texto livre interpretado por IA (OpenRouter) |
| CU06 | Orçamentos | Todos autenticados | Proposta a partir de um cálculo, com cliente, emissão, aprovação, reprovação, cancelamento e exclusão |
| CU07 | Agenda | Todos autenticados | Agendamentos vinculados a orçamentos aprovados (medição, instalação e compromissos) |
| — | Visão geral | Todos autenticados | Indicadores do mês: orçamentos, faturamento previsto, produtos, estoque baixo e serviços agendados |

Perfis: **Administrador**, **Vendas** e **Instalacao**.

Fluxo típico: cadastrar produtos → registrar estoque → calcular materiais → gerar orçamento → aprovar → agendar o serviço. A visão geral consolida o mês corrente.

## Backend (`apps/api`)

API NestJS documentada no Swagger em `/api`. Arquitetura em camadas:

**Controller → Service → Repository → entidade TypeORM**

Validação global com `class-validator` (`whitelist`, campos extras rejeitados). Quase todas as rotas exigem `Authorization: Bearer <accessToken>`. O CORS aceita as origens de `WEB_ORIGIN` (várias, separadas por vírgula).

Persistência em **PostgreSQL** via TypeORM (`DATABASE_URL`). Com `TYPEORM_SYNC=true` (padrão), o schema é criado ou atualizado na subida.

### Módulos e rotas

| Prefixo | Tag Swagger | Principais operações |
|---|---|---|
| `POST /auth/login` | autenticacao | Autentica e devolve `accessToken` e dados do usuário |
| `/usuarios` | usuarios | `POST`, `GET` (paginado), `GET /:id`, `PATCH /:id` — só Administrador |
| `/produtos` | produtos | CRUD, `GET /ativos`, `GET /logs` (auditoria). Escrita restrita a Administrador e Vendas |
| `/estoque` | estoque | `GET` saldos paginados, `GET /produtos-opcoes`, `GET /movimentacoes`, `GET /:produtoId`, `POST /entradas`, `POST /saidas`, `POST /ajustes` |
| `/calculos-materiais` | calculos-materiais | `GET /opcoes`, listagem, `POST /manual`, `POST /ia/interpretar`, `PATCH /:id/recalcular` — Administrador e Vendas |
| `/orcamentos` | orcamentos | CRUD, `GET /aprovados-para-agendamento`, `POST /:id/emitir`, `/aprovar`, `/reprovar`, `/cancelar` |
| `/agenda` | agenda | CRUD de agendamentos, com filtro por data, período, cliente ou status |
| `GET /indicadores` | indicadores | Métricas do mês civil e os 5 orçamentos mais recentes do período |

Situações de orçamento: **Rascunho → Emitido → Aprovado**, ou **Reprovado** / **Cancelado**. Orçamento emitido não é excluído: é cancelado. Exclusão é bloqueada se houver agendamento ativo. Aprovar libera o orçamento para a agenda.

Estoque trabalha com **lotes**. Saída e ajuste exigem lote e não permitem saldo negativo. Cada movimentação fica no histórico (entrada, saída, ajuste), com código sequencial.

Na primeira subida sem produtos de cálculo, a API semeia um catálogo mínimo de materiais de forro PVC para a calculadora funcionar.

### Seed do administrador

Se não houver usuários, a API cria:

```json
{
  "nome": "admin",
  "email": "admin@forros.com",
  "senha": "123456",
  "funcao": "Administrador"
}
```

No Swagger: `POST /auth/login` e, em **Authorize**, o `accessToken` retornado.

### Assistente de medidas (CU05)

A interpretação de texto livre usa **somente** OpenRouter. Sem `OPENROUTER_API_KEY`, a aba Assistente de IA responde indisponível e o cálculo manual continua funcionando. A chave fica só no backend: o Angular chama a API, e a API chama o OpenRouter.

Diagnóstico local:

```bash
pnpm --filter @art-decor/api exec node scripts/probe-openrouter-medidas.mjs
```

Detalhes de deploy: `docs/railway-openrouter.md`.

### Variáveis de ambiente

Copie `apps/api/.env.example` para `apps/api/.env`.

| Variável | Obrigatória | Função |
|---|---|---|
| `PORT` | não | Porta local (padrão `3000`; no Railway vem de `PORT`) |
| `DATABASE_URL` | sim | PostgreSQL |
| `TYPEORM_SYNC` | não | `true` cria/atualiza tabelas na subida |
| `DATABASE_SSL` | não | `true` se o provedor exigir SSL |
| `JWT_SECRET` | sim em produção | Segredo do token |
| `WEB_ORIGIN` | sim | Origens CORS do frontend |
| `OPENROUTER_API_KEY` | para a IA | Chave OpenRouter, sem aspas |
| `OPENROUTER_MODEL` | não | Padrão `openrouter/free` |
| `OPENROUTER_BASE_URL` | não | Padrão `https://openrouter.ai/api/v1` |
| `OPENROUTER_TIMEOUT_MS` | não | Padrão `30000` |
| `OPENROUTER_HTTP_REFERER` | não | Referer enviado ao OpenRouter |

### Testes da API

Testes unitários em `apps/api/test/unit` (Jest) e e2e em `apps/api/test` (`jest-e2e.json`). Na raiz:

```bash
pnpm --filter @art-decor/api test
pnpm --filter @art-decor/api test:e2e
```

## Frontend (`apps/web`)

Painel Angular 20 com componentes standalone, rotas lazy, signals e formulários reativos. O shell (`AppShell`) traz sidebar, cabeçalho e área autenticada. Itens de menu que o perfil não pode ver ficam ocultos; a rota ainda é protegida e, se o acesso for negado, o usuário volta para a visão geral com aviso.

A sessão guarda o JWT (e os dados do usuário) no cliente. Um interceptor envia `Authorization: Bearer` e, em `401` fora do login, encerra a sessão e redireciona para `/login`.

### Telas

| Rota | Tela | Acesso |
|---|---|---|
| `/login` | Entrada (e-mail, senha, lembrar acesso) | Visitante |
| `/visao-geral` | Saudação, cards do mês e orçamentos recentes | Autenticado |
| `/usuarios` | Lista paginada, inclusão, edição e inativação | Administrador |
| `/produtos` | Catálogo paginado, busca, situação e formulário | Autenticado (escrita conforme a API) |
| `/estoque` | Saldos, lotes, alertas de estoque baixo, entrada, saída, ajuste e histórico | Autenticado |
| `/calculadora` | Cálculo manual (largura, comprimento, acabamento, margem de perda) e Assistente de IA (texto livre); encaminha o resultado ao orçamento | Administrador e Vendas |
| `/orcamentos` | Lista com filtros (número, cliente, situação, período), paginação e ações de ciclo de vida | Autenticado |
| `/orcamentos/novo` e `/orcamentos/:id` | Formulário do cliente, itens do cálculo e valores | Autenticado |
| `/agenda` | Compromissos com filtros, criação a partir de orçamento aprovado, edição e exclusão | Autenticado |

Listagens de produtos, estoque, orçamentos e agenda usam paginação no servidor.

### Como o frontend fala com a API

| Ambiente | `apiBaseUrl` | Arquivo |
|---|---|---|
| Desenvolvimento | `/backend` | `apps/web/src/environments/environment.development.ts` |
| Produção | `https://api-artdecor.up.railway.app` | `apps/web/src/environments/environment.ts` |

No `ng serve`, o proxy (`apps/web/proxy.conf.json`) reescreve `/backend` para `http://localhost:3000`. Em produção a URL é absoluta; o backend precisa ter essa origem em `WEB_ORIGIN`.

Cada feature tem um cliente HTTP próprio (`*.api.ts`) ao lado da página. A UI compartilhada fica em `apps/web/src/app/shared/ui` (botão, alerta, diálogo, paginação, estados vazio e de carregamento, badge de status).

### Testes do frontend

```bash
pnpm --filter @art-decor/web test
```

Karma com Chrome headless. O lint do pacote é a checagem de tipos (`tsc --noEmit`).

O plano que originou as telas está em `docs/plano-implementacao-frontend.md`.

## Pré-requisitos

- Node.js 18+ (recomendado 22 LTS; o build no Railway usa Node 22)
- [pnpm](https://pnpm.io/) 10+ (o repositório fixa `pnpm@10.18.2`)
- PostgreSQL acessível via `DATABASE_URL`

## Instalação

Na raiz:

```bash
pnpm install
cp apps/api/.env.example apps/api/.env
```

Ajuste `DATABASE_URL`, `WEB_ORIGIN` (padrão `http://localhost:4200`) e, se for usar a calculadora por IA, `OPENROUTER_API_KEY`.

## Desenvolvimento

Sobe API e web juntos:

```bash
pnpm dev
```

- Web: http://localhost:4200
- API: http://localhost:3000
- Swagger: http://localhost:3000/api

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

Build de produção da API: `pnpm --filter @art-decor/api start:prod` (`node dist/main`). Build do Angular: `pnpm --filter @art-decor/web build`.

## Deploy da API no Railway

O `railway.toml` usa **Nixpacks** (não depende de Docker local). No serviço da API:

- **Root Directory**: deixe **vazio** (raiz do monorepo). Não use `apps/api` — o build falha com `"/apps/api": not found`.

1. Aponte o serviço da API para este repositório, na raiz.
2. Em **Variables** do serviço da API (não do Postgres e não do frontend):

| Variável | Obrigatória | Exemplo |
|---|---|---|
| `DATABASE_URL` | sim | `${{Postgres.DATABASE_URL}}` |
| `JWT_SECRET` | sim | segredo longo |
| `WEB_ORIGIN` | sim | URL do frontend publicado |
| `OPENROUTER_API_KEY` | para IA | `sk-or-v1-...` (sem aspas) |
| `OPENROUTER_MODEL` | não | `openrouter/free` |
| `OPENROUTER_BASE_URL` | não | `https://openrouter.ai/api/v1` |
| `OPENROUTER_TIMEOUT_MS` | não | `30000` |
| `TYPEORM_SYNC` | não | `true` |

3. Faça **Redeploy**.
4. Nos logs, confira `OpenRouter: habilitado`. `desabilitado` significa que a chave não está neste serviço ou o deploy não a leu.

O frontend de produção aponta para `https://api-artdecor.up.railway.app`. Ao publicar o Angular em outro host, inclua essa URL em `WEB_ORIGIN`.

## Estrutura

```
/
├── apps/
│   ├── api/                 # NestJS
│   │   ├── src/
│   │   │   ├── controllers/
│   │   │   ├── services/
│   │   │   ├── repositories/
│   │   │   ├── entities/
│   │   │   ├── models/      # DTOs e contratos por caso de uso
│   │   │   ├── modules/
│   │   │   └── auth/        # JWT e papéis
│   │   └── test/
│   └── web/                 # Angular
│       └── src/app/
│           ├── core/        # sessão, guards, interceptor, URL da API
│           ├── layout/      # shell, sidebar, cabeçalho
│           ├── features/    # uma pasta por tela
│           └── shared/ui/
├── docs/
├── package.json
├── pnpm-workspace.yaml
├── turbo.json
├── railway.toml
└── nixpacks.toml
```
