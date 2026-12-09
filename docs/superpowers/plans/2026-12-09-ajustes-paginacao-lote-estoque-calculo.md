# Paginação no Backend, Controle de Lotes, Limite Mínimo de Estoque e Nomeação de Cálculos — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implementar paginação SQL no backend nas 6 listagens com `app-pagination` no Angular, controle transacional de estoque por lote, limite mínimo de estoque configurável por produto com alertas dinâmicos, e nomeação opcional de cálculos na Calculadora exibida no Orçamento.

**Architecture:** Segue a Abordagem A do design aprovado: `item_estoque` permanece como saldo total consolidado por produto enquanto a nova tabela `item_estoque_lote` mantém o saldo por `(produto_id, lote)` sincronizado atomicamente em transação com `movimentacao_estoque` (que registra `lote`, `saldo_lote_anterior` e `saldo_lote_posterior`). Todas as 6 listagens adotam `PaginacaoQueryDto` (`page` padrão `1`, `limit` padrão `10`, máx. `100`) com `QueryBuilder` (`take`/`skip` + `COUNT`) e ordenação determinística.

**Tech Stack:** NestJS 11, TypeORM 0.3 (PostgreSQL), `class-validator`/`class-transformer`, Jest, Angular 20 (standalone, signals, Reactive Forms), Jasmine/Karma, pnpm + Turborepo.

**Spec:** `docs/superpowers/specs/2026-12-09-ajustes-paginacao-lote-estoque-calculo-design.md`

---

## Global Constraints

- **ValidationPipe estrito (`apps/api/src/main.ts`):** `whitelist: true`, `forbidNonWhitelisted: true`, `transform: true` — todo query param ou campo de body novo precisa de decorators `class-validator`/`class-transformer` no DTO.
- **Schema aditivo (`TYPEORM_SYNC=true`):** apenas novas tabelas e novas colunas `nullable: true` ou com `default`; nunca alterar PK de tabela existente (`item_estoque` mantém `produto_id` como PK).
- **Paginação real no banco:** proibido paginar fatiando arrays em memória no frontend ou carregando a tabela inteira no backend para fatiar em JS.
- **Compatibilidade de contratos:** manter chaves existentes nas respostas (`produtos`, `itens`, `movimentacoes`, `orcamentos`, `agendamentos`, `usuarios`, `total`, `totalEstoqueBaixo`) e adicionar `page`, `limit`, `totalPages`.
- **Sem pacote compartilhado de tipos:** cada feature em `apps/web/src/app/features/*/*.api.ts` declara suas interfaces alinhadas à API.
- **Dependências do workspace:** antes de rodar testes pela primeira vez, garanta `pnpm install` na raiz caso `apps/api/node_modules` ou `apps/web/node_modules` não existam.

## Review Focus

1. **Saída/Redução acima do saldo do lote (mesmo com saldo total suficiente):** produto com `Lote A: 10` e `Lote B: 20` (total `30`); saída ou ajuste `Reduzir` de `15` no `Lote A` deve falhar com HTTP 400 informando saldo disponível de `10` no lote — testado na Task 3.
2. **Continuidade de saldos legados sem lote:** produto já existente com `item_estoque = 25` e zero linhas em `item_estoque_lote` deve ser lido como `lotes: [{ lote: null, quantidadeAtual: 25 }]`, permitir saída sem lote (`25 → 15`) e permitir entrada em novo lote `'LOTE-A'` sem perder os `25` legados (`Sem lote: 25` + `LOTE-A: 10`, total `35`) — testado na Task 3.
3. **Limite mínimo igual a zero (`limiteMinimoEstoque = 0`):** não pode cair no padrão `30`; com `quantidadeAtual = 1` retorna `Em estoque` (`abaixoNivelRecomendado = false`), e com `quantidadeAtual = 0` retorna `Sem estoque` (`abaixoNivelRecomendado = true`) — testado nas Tasks 2 e 3.
4. **Conflito de rota e bordas de paginação:** `GET /estoque/produtos-opcoes` declarado antes de `GET /estoque/:produtoId`; `page=0` ou `limit=101` rejeitados pelo `ValidationPipe`; `page` maior que `totalPages` retorna lista vazia com `total` e `totalPages` corretos — testado nas Tasks 1 e 3.
5. **Exclusão do último item da página > 1 e reset de filtro no frontend:** excluir o último item da página 2 deve recuar para a página 1 e recarregar; alterar qualquer filtro na página 3 deve voltar para a página 1 — testado nas Tasks 5 e 6.

---

## File Structure

### Backend (`apps/api`)
- **Create:** `src/models/common/paginacao-query.dto.ts` — `PaginacaoQueryDto`, `PaginacaoMeta`, `normalizarPaginacao()`, `calcularPaginacao()`.
- **Create:** `src/models/usuario/usuario-filtro.dto.ts` — `UsuarioFiltroDto extends PaginacaoQueryDto`.
- **Create:** `src/models/estoque/estoque-filtro.dto.ts` — `EstoqueFiltroDto extends PaginacaoQueryDto`.
- **Create:** `src/entities/item-estoque-lote.entity.ts` — tabela `item_estoque_lote` (`produto_id`, `lote`, `quantidade_atual`, `atualizado_em`).
- **Modify:** `src/entities/index.ts`, `src/modules/produto.module.ts` — registrar `ItemEstoqueLoteEntity`.
- **Modify:** `src/entities/produto.entity.ts`, `src/entities/movimentacao-estoque.entity.ts`, `src/entities/calculo-materiais.entity.ts` — novas colunas aditivas.
- **Modify:** `src/mappers/domain.mappers.ts` — mappers para `limiteMinimoEstoque`, `ItemEstoqueLote`, `lote` + `saldoLoteAnterior`/`saldoLotePosterior`, `CalculoMateriais.nome`.
- **Modify:** DTOs/Models de `produto`, `estoque`, `orcamento`, `agenda`, `usuario`, `calculo-materiais`.
- **Modify:** Repositories (`usuario`, `orcamento`, `agendamento`, `produto`, `estoque`) + `test/helpers/fake-repositories.ts` — paginação SQL determinística e transações de lote.
- **Modify:** Services & Controllers (`usuario`, `orcamento`, `agenda`, `produto`, `estoque`, `calculo-materiais`).
- **Test:** `test/unit/services/*.spec.ts` + `test/unit/services/usuario.service.spec.ts` (novo).

### Frontend (`apps/web`)
- **Create:** `src/app/shared/ui/pagination/paginacao-api.ts` — interface reutilizável `PaginacaoMetaDto` (`page`, `limit`, `total`, `totalPages`).
- **Modify:** `src/app/features/{produtos,orcamentos,agenda,usuarios,estoque,calculadora}/*.{api,page}.{ts,html,css}` e `src/app/features/orcamentos/orcamento-form.page.{ts,html}`.
- **Verify/Preserve:** `src/app/core/busca-global.service.ts` (compatível com assinatura atualizada de `UsuariosApi.listar`).
- **Test:** specs unitários das páginas/lógica alterada em `apps/web/src/app/features/*/*.spec.ts`.

---

### Task 1: Infraestrutura de Paginação e Paginação SQL em Usuários, Orçamentos e Agenda (Backend)

**Files:**
- Create: `apps/api/src/models/common/paginacao-query.dto.ts`
- Create: `apps/api/src/models/usuario/usuario-filtro.dto.ts`
- Modify: `apps/api/src/models/orcamento/orcamento-filtro.dto.ts`
- Modify: `apps/api/src/models/agenda/agendamento-filtro.dto.ts`
- Modify: `apps/api/src/repositories/usuario.repository.ts`
- Modify: `apps/api/src/repositories/orcamento.repository.ts`
- Modify: `apps/api/src/repositories/agendamento.repository.ts`
- Modify: `apps/api/src/services/usuario.service.ts`
- Modify: `apps/api/src/services/orcamento.service.ts`
- Modify: `apps/api/src/services/agenda.service.ts`
- Modify: `apps/api/src/controllers/usuario.controller.ts`
- Modify: `apps/api/test/helpers/fake-repositories.ts`
- Create: `apps/api/test/unit/services/usuario.service.spec.ts`
- Modify: `apps/api/test/unit/services/orcamento.service.spec.ts`
- Modify: `apps/api/test/unit/services/agenda.service.spec.ts`

**Interfaces:**
- Produces:
  - `PaginacaoQueryDto` (`page?: number`, `limit?: number`)
  - `PaginacaoMeta` (`{ total: number; page: number; limit: number; totalPages: number }`)
  - `normalizarPaginacao(dto?: { page?: number; limit?: number }): { page: number; limit: number; skip: number }` (defaults `page = 1`, `limit = 10`, clamps `limit` in `1..100`)
  - `calcularPaginacao(total: number, page: number, limit: number): PaginacaoMeta` (`totalPages = total === 0 ? 0 : Math.ceil(total / limit)`)
  - `UsuarioService.listar(filtros?: UsuarioFiltroDto | string): Promise<PaginacaoMeta & { usuarios: UsuarioResponseDto[] }>`
  - `OrcamentoService.listar(filtros?: OrcamentoFiltroDto): Promise<PaginacaoMeta & { orcamentos: OrcamentoResponseDto[] }>`
  - `AgendaService.listar(filtros?: AgendamentoFiltroDto): Promise<PaginacaoMeta & { agendamentos: AgendamentoResponseDto[] }>`

- [ ] **Step 1: Escrever os testes que falham para paginação em `usuario`, `orcamento` e `agenda` + validação de `PaginacaoQueryDto`**

Em `apps/api/test/unit/services/usuario.service.spec.ts`:
- Testa `PaginacaoQueryDto` via `plainToInstance` + `validateSync`: aceita `{ page: '2', limit: '10' }`, rejeita `page: 0`, rejeita `limit: 101`.
- Cria 12 usuários via `usuarioService.criar`, chama `listar({ page: 2, limit: 5 })` e afirma `total === 12`, `page === 2`, `limit === 5`, `totalPages === 3`, `usuarios.length === 5`, ordenados por `nome ASC`.
- Chama `listar({ page: 99, limit: 5 })` e afirma `usuarios.length === 0`, `total === 12`, `totalPages === 3`, `page === 99`.

Em `apps/api/test/unit/services/orcamento.service.spec.ts`:
- Cria 3 orçamentos, chama `listar({ page: 2, limit: 2 })` e afirma `total === 3`, `page === 2`, `limit === 2`, `totalPages === 2`, `orcamentos.length === 1`, e que `page: 1, limit: 2` retorna os 2 de maior `numero` (`numero DESC`).

Em `apps/api/test/unit/services/agenda.service.spec.ts`:
- Cria 3 agendamentos em datas distintas, chama `listar({ page: 2, limit: 2 })` e afirma `total === 3`, `page === 2`, `limit === 2`, `totalPages === 2`, `agendamentos.length === 1`, ordenados por `dataInicio ASC`.

- [ ] **Step 2: Rodar os testes para confirmar falha**

Run: `pnpm --filter @art-decor/api test -- usuario.service.spec.ts orcamento.service.spec.ts agenda.service.spec.ts`
Expected: FAIL (módulo `paginacao-query.dto` inexistente / campos `page`/`limit`/`totalPages` ausentes).

- [ ] **Step 3: Criar `PaginacaoQueryDto` e `UsuarioFiltroDto`, e estender `OrcamentoFiltroDto` e `AgendamentoFiltroDto`**

- Em `apps/api/src/models/common/paginacao-query.dto.ts`: declarar `PAGINACAO_LIMITE_PADRAO = 10`, `PAGINACAO_LIMITE_MAXIMO = 100`, `PaginacaoQueryDto` com `@ApiPropertyOptional`, `@IsOptional()`, `@Type(() => Number)`, `@IsInt()`, `@Min(1)` para `page` e `@Max(100)` adicional para `limit`, interface `PaginacaoMeta`, `normalizarPaginacao()` e `calcularPaginacao()`.
- Em `apps/api/src/models/usuario/usuario-filtro.dto.ts`: `UsuarioFiltroDto extends PaginacaoQueryDto` com `filtro?: string`.
- Em `orcamento-filtro.dto.ts` e `agendamento-filtro.dto.ts`: `extends PaginacaoQueryDto`.

- [ ] **Step 4: Implementar paginação SQL nos repositórios, services, controller e `Fake*Repository`**

- `UsuarioRepository.searchPaginado(filtros?: UsuarioFiltroDto): Promise<{ itens: Usuario[]; total: number }>` usando `QueryBuilder` com `orderBy('u.nome', 'ASC').addOrderBy('u.id', 'ASC').skip(skip).take(limit).getManyAndCount()`.
- `OrcamentoRepository.searchPaginado(filtros?: OrcamentoFiltroDto): Promise<{ itens: Orcamento[]; total: number }>` com `orderBy('o.numero', 'DESC').addOrderBy('o.id', 'DESC').skip(skip).take(limit).getManyAndCount()` e `hydrate` apenas nos itens da página (mantém `search()` intacto para `IndicadoresService`).
- `AgendamentoRepository.searchPaginado(filtros?: AgendamentoFiltroDto): Promise<{ itens: Agendamento[]; total: number }>` com `orderBy('a.data_inicio', 'ASC').addOrderBy('a.id', 'ASC').skip(skip).take(limit).getManyAndCount()` e `hydrate` apenas nos itens da página (mantém `search()` intacto para `IndicadoresService`).
- Atualizar `UsuarioService.listar` (aceitando `UsuarioFiltroDto | string` para compatibilidade com testes/chamadas internas), `OrcamentoService.listar`, `AgendaService.listar` e `UsuarioController.listar(@Query() filtros: UsuarioFiltroDto)`.
- Espelhar `searchPaginado` com a mesma ordenação determinística em `FakeUsuarioRepository`, `FakeOrcamentoRepository` e `FakeAgendamentoRepository`.

- [ ] **Step 5: Rodar toda a suíte backend para verificar aprovação**

Run: `pnpm --filter @art-decor/api test`
Expected: PASS em todas as suítes unitárias.

- [ ] **Step 6: Commit**

```bash
git add apps/api/src/models/common/paginacao-query.dto.ts apps/api/src/models/usuario/usuario-filtro.dto.ts apps/api/src/models/orcamento/orcamento-filtro.dto.ts apps/api/src/models/agenda/agendamento-filtro.dto.ts apps/api/src/repositories/usuario.repository.ts apps/api/src/repositories/orcamento.repository.ts apps/api/src/repositories/agendamento.repository.ts apps/api/src/services/usuario.service.ts apps/api/src/services/orcamento.service.ts apps/api/src/services/agenda.service.ts apps/api/src/controllers/usuario.controller.ts apps/api/test/helpers/fake-repositories.ts apps/api/test/unit/services/usuario.service.spec.ts apps/api/test/unit/services/orcamento.service.spec.ts apps/api/test/unit/services/agenda.service.spec.ts
git commit -m "feat(api): adiciona paginacao SQL em usuarios, orcamentos e agenda"
```

---

### Task 2: Limite Mínimo de Estoque e Paginação SQL em Produtos (Backend)

**Files:**
- Modify: `apps/api/src/entities/produto.entity.ts`
- Modify: `apps/api/src/models/produto/produto.model.ts`
- Modify: `apps/api/src/models/produto/create-produto.dto.ts`
- Modify: `apps/api/src/models/produto/update-produto.dto.ts`
- Modify: `apps/api/src/models/produto/produto-response.dto.ts`
- Modify: `apps/api/src/models/produto/produto-filtro.dto.ts`
- Modify: `apps/api/src/mappers/domain.mappers.ts`
- Modify: `apps/api/src/repositories/produto.repository.ts`
- Modify: `apps/api/src/services/produto.service.ts`
- Modify: `apps/api/test/helpers/fake-repositories.ts`
- Modify: `apps/api/test/unit/services/produto.service.spec.ts`

**Interfaces:**
- Consumes: `PaginacaoQueryDto`, `PaginacaoMeta`, `normalizarPaginacao`, `calcularPaginacao` (Task 1); `ESTOQUE_NIVEL_RECOMENDADO_PADRAO = 30`.
- Produces:
  - `Produto.limiteMinimoEstoque: number` (default `30` quando omitido)
  - `ProdutoEntity.limiteMinimoEstoque` (`name: 'limite_minimo_estoque'`, `decimal(12, 3)`, `default: 30`)
  - `CreateProdutoDto.limiteMinimoEstoque?: number` (`@IsOptional() @IsNumber() @Min(0)`)
  - `UpdateProdutoDto.limiteMinimoEstoque?: number` (`@IsOptional() @IsNumber() @Min(0)`)
  - `ProdutoResponseDto.limiteMinimoEstoque: number`
  - `ProdutoRepository.searchPaginado(filtros?: ProdutoFiltroDto): Promise<{ itens: Produto[]; total: number }>` e `count(): Promise<number>`
  - `ProdutoService.listar(filtros?: ProdutoFiltroDto): Promise<PaginacaoMeta & { mensagem?: string; produtos: ProdutoResponseDto[] }>`

- [ ] **Step 1: Escrever os testes que falham em `produto.service.spec.ts`**

Adicionar casos em `apps/api/test/unit/services/produto.service.spec.ts`:
- Criar produto sem informar `limiteMinimoEstoque` retorna `limiteMinimoEstoque === 30`.
- Criar produto com `limiteMinimoEstoque: 0` preserva exatamente `0` (Review Focus #3).
- Criar/atualizar produto com `limiteMinimoEstoque: -1` lança `BadRequestException` com `campo: 'limiteMinimoEstoque'`.
- Atualizar `limiteMinimoEstoque` de `30` para `12` persiste e retorna `12`.
- Criar 12 produtos e chamar `listar({ page: 2, limit: 5 })` retorna `total: 12`, `page: 2`, `limit: 5`, `totalPages: 3`, `produtos.length === 5`, ordenados por `nome ASC`.
- `listar()` com base vazia retorna `total: 0`, `totalPages: 0`, `mensagem: 'Nenhum produto cadastrado'`; com filtro sem match retorna `total: 0`, `totalPages: 0`, `mensagem: 'Nenhum produto encontrado'`.

- [ ] **Step 2: Rodar o teste para confirmar falha**

Run: `pnpm --filter @art-decor/api test -- produto.service.spec.ts`
Expected: FAIL (`limiteMinimoEstoque` indefinido / `page`, `totalPages` ausentes).

- [ ] **Step 3: Adicionar `limiteMinimoEstoque` em Entity, Model, DTOs e Mapper**

- `ProdutoEntity`: coluna `@Column({ name: 'limite_minimo_estoque', type: 'decimal', precision: 12, scale: 3, default: 30 }) limiteMinimoEstoque!: string;`.
- `Produto`: `limiteMinimoEstoque: number` (default `30` quando `data.limiteMinimoEstoque === undefined`, preservando `0`).
- `CreateProdutoDto` e `UpdateProdutoDto`: `limiteMinimoEstoque?: number` com `@IsOptional()`, `@IsNumber()`, `@Min(0)`.
- `ProdutoResponseDto.fromModel`: inclui `dto.limiteMinimoEstoque = produto.limiteMinimoEstoque`.
- `domain.mappers.ts`: mapear `produtoToEntity` (`String(m.limiteMinimoEstoque)`) e `produtoToModel` (`e.limiteMinimoEstoque !== null && e.limiteMinimoEstoque !== undefined ? num(e.limiteMinimoEstoque) : ESTOQUE_NIVEL_RECOMENDADO_PADRAO`).

- [ ] **Step 4: Implementar paginação SQL em `ProdutoRepository`, `ProdutoService` e `FakeProdutoRepository`**

- `ProdutoFiltroDto extends PaginacaoQueryDto`.
- `ProdutoRepository`: adicionar `count(): Promise<number>` e `searchPaginado(filtros?: ProdutoFiltroDto)` com `QueryBuilder` (filtros `busca` em `nome`/`codigo`, `categoria` ILIKE, `situacao`), `orderBy('p.nome', 'ASC').addOrderBy('p.id', 'ASC')`, `.skip(skip).take(limit).getManyAndCount()`, hidratando histórico apenas para os itens da página.
- `ProdutoService.criar` e `atualizar`: validar `limiteMinimoEstoque >= 0` (lançando `BadRequestException({ campo: 'limiteMinimoEstoque', ... })`), persistir valor informado (preservando `0`).
- `ProdutoService.listar`: usar `searchPaginado(filtros)`; apenas quando `total === 0`, chamar `produtoRepository.count()` para escolher entre `'Nenhum produto cadastrado'` e `'Nenhum produto encontrado'`. Retornar `{ ...calcularPaginacao(total, page, limit), produtos }`.
- Atualizar `FakeProdutoRepository` com `count()` e `searchPaginado()`.

- [ ] **Step 5: Rodar os testes para verificar aprovação**

Run: `pnpm --filter @art-decor/api test`
Expected: PASS em todas as suítes unitárias.

- [ ] **Step 6: Commit**

```bash
git add apps/api/src/entities/produto.entity.ts apps/api/src/models/produto/ apps/api/src/mappers/domain.mappers.ts apps/api/src/repositories/produto.repository.ts apps/api/src/services/produto.service.ts apps/api/test/helpers/fake-repositories.ts apps/api/test/unit/services/produto.service.spec.ts
git commit -m "feat(api): adiciona limiteMinimoEstoque e paginacao SQL em produtos"
```

---

### Task 3: Controle de Lotes no Estoque, Alertas por Limite Mínimo e Paginação SQL em Estoque e Histórico (Backend)

**Files:**
- Create: `apps/api/src/entities/item-estoque-lote.entity.ts`
- Create: `apps/api/src/models/estoque/estoque-filtro.dto.ts`
- Modify: `apps/api/src/entities/index.ts`
- Modify: `apps/api/src/entities/movimentacao-estoque.entity.ts`
- Modify: `apps/api/src/modules/produto.module.ts`
- Modify: `apps/api/src/models/estoque/estoque.model.ts`
- Modify: `apps/api/src/models/estoque/estoque-response.dto.ts`
- Modify: `apps/api/src/models/estoque/registrar-entrada.dto.ts`
- Modify: `apps/api/src/models/estoque/registrar-saida.dto.ts`
- Modify: `apps/api/src/models/estoque/registrar-ajuste.dto.ts`
- Modify: `apps/api/src/models/estoque/historico-movimentacao-filtro.dto.ts`
- Modify: `apps/api/src/mappers/domain.mappers.ts`
- Modify: `apps/api/src/repositories/estoque.repository.ts`
- Modify: `apps/api/src/services/estoque.service.ts`
- Modify: `apps/api/src/controllers/estoque.controller.ts`
- Modify: `apps/api/test/helpers/fake-repositories.ts`
- Modify: `apps/api/test/unit/services/estoque.service.spec.ts`

**Interfaces:**
- Consumes: `PaginacaoQueryDto`, `PaginacaoMeta`, `normalizarPaginacao`, `calcularPaginacao` (Task 1); `Produto.limiteMinimoEstoque` (Task 2).
- Produces:
  - `ItemEstoqueLoteEntity` (`tabela item_estoque_lote`: PK composta `(produto_id, lote)`, `quantidade_atual`, `atualizado_em`)
  - `LoteEstoqueResponseDto` (`{ lote: string | null; quantidadeAtual: number; atualizadoEm: Date }`)
  - `OpcaoProdutoEstoqueDto` (`{ produtoId: string; codigo: string; nome: string; unidadeMedida: string; situacao: SituacaoProduto; quantidadeAtual: number }`)
  - `SaldoEstoqueResponseDto`: inclui `limiteMinimoEstoque: number` e `lotes: LoteEstoqueResponseDto[]`; `calcularStatusEstoque(quantidadeAtual: number, limiteMinimoEstoque = ESTOQUE_NIVEL_RECOMENDADO_PADRAO): StatusNivelEstoque`
  - `MovimentacaoEstoqueResponseDto`: inclui `lote: string | null`, `saldoLoteAnterior: number | null`, `saldoLotePosterior: number | null`
  - `EstoqueController`:
    - `GET /estoque` (`@Query() filtros: EstoqueFiltroDto`) → `PaginacaoMeta & { totalEstoqueBaixo: number; mensagem?: string; itens: SaldoEstoqueResponseDto[] }`
    - `GET /estoque/produtos-opcoes` (declarado ANTES de `@Get(':produtoId')`) → `OpcaoProdutoEstoqueDto[]`
    - `GET /estoque/movimentacoes` (`@Query() filtros: HistoricoMovimentacaoFiltroDto`) → `PaginacaoMeta & { mensagem?: string; movimentacoes: MovimentacaoEstoqueResponseDto[] }`
    - `GET /estoque/:produtoId` → `SaldoEstoqueResponseDto` (com `lotes` e `limiteMinimoEstoque`)

- [ ] **Step 1: Escrever os testes que falham em `estoque.service.spec.ts`**

Adicionar testes cobrindo todos os requisitos e Review Focus #1, #2, #3, #4:
- **Alerta por `limiteMinimoEstoque` customizado:** produto com `limiteMinimoEstoque: 10`: com `10` → `Estoque baixo` (`abaixoNivelRecomendado: true`); com `11` → `Em estoque` (`false`); com `0` → `Sem estoque` (`true`).
- **`limiteMinimoEstoque = 0` (Review Focus #3):** produto com `limiteMinimoEstoque: 0` e saldo `1` → `Em estoque` (`abaixoNivelRecomendado: false`); saldo `0` → `Sem estoque` (`true`).
- **Produto inativo fora de `totalEstoqueBaixo`:** produto inativo com saldo `0` não incrementa `totalEstoqueBaixo`, mas aparece em `consultarEstoque` e em `listarOpcoesProdutos()`.
- **Múltiplos lotes por produto + saldo consolidado:** entrada de `10` em `'LOTE-A'` e `20` em `'LOTE-B'` resulta em `quantidadeAtual === 30`, `lotes` com `LOTE-A: 10` e `LOTE-B: 20`; saída de `5` em `'LOTE-A'` registra `lote: 'LOTE-A'`, `saldoAnterior: 30`, `saldoPosterior: 25`, `saldoLoteAnterior: 10`, `saldoLotePosterior: 5`, deixando `LOTE-A: 5` e `LOTE-B: 20`.
- **Bloqueio de saldo negativo por lote (Review Focus #1):** com `LOTE-A: 10` e `LOTE-B: 20`, saída ou ajuste `Reduzir` de `15` no `'LOTE-A'` lança `BadRequestException` com `campo: 'quantidade'` e `saldoDisponivel: 10`.
- **Continuidade de saldo legado (Review Focus #2):** produto com saldo legado `25` em `item_estoque` e nenhum registro em `item_estoque_lote` retorna `lotes: [{ lote: null, quantidadeAtual: 25 }]`; entrada de `10` em `'LOTE-A'` mantém `Sem lote: 25` e `LOTE-A: 10` (total `35`); saída sem informar `lote` de `10` reduz `Sem lote` para `15` (total `25`).
- **Ajuste herdando lote da movimentação de origem:** `registrarAjuste` com `movimentacaoOrigemId` e sem `lote` herda o `lote` da movimentação original.
- **Lote zerado oculto em `lotes`:** ao zerar `'LOTE-A'`, `lotes` retorna apenas `'LOTE-B'` (mantendo histórico de `'LOTE-A'`).
- **Paginação em `consultarEstoque` e `consultarHistorico` + filtro `lote` no histórico:** criar 12 produtos e 12 movimentações; validar `page: 2, limit: 5` em ambos (`total: 12, page: 2, limit: 5, totalPages: 3`), `totalEstoqueBaixo` refletindo contagem global independente da página/busca, e `consultarHistorico({ lote: 'lote-a' })` filtrando case-insensitive.

- [ ] **Step 2: Rodar o teste para confirmar falha**

Run: `pnpm --filter @art-decor/api test -- estoque.service.spec.ts`
Expected: FAIL.

- [ ] **Step 3: Criar `ItemEstoqueLoteEntity`, `EstoqueFiltroDto` e atualizar entities/models/DTOs/mappers**

- Criar `apps/api/src/entities/item-estoque-lote.entity.ts` (`@Entity({ name: 'item_estoque_lote' })` com `@PrimaryColumn({ name: 'produto_id', type: 'varchar', length: 36 })`, `@PrimaryColumn({ type: 'varchar', length: 60 }) lote!: string`, `@Column({ name: 'quantidade_atual', type: 'decimal', precision: 12, scale: 3, default: 0 })`, `@Column({ name: 'atualizado_em', type: 'timestamp' })`). Exportar em `entities/index.ts` e registrar em `TypeOrmModule.forFeature([...])` no `ProdutoModule`.
- `MovimentacaoEstoqueEntity`: adicionar colunas nullable `lote` (`varchar(60)`), `saldoLoteAnterior` (`saldo_lote_anterior`, `decimal(12, 3)`), `saldoLotePosterior` (`saldo_lote_posterior`, `decimal(12, 3)`).
- `estoque.model.ts`: adicionar classe `ItemEstoqueLote` (`produtoId`, `lote: string | null`, `quantidadeAtual`, `atualizadoEm`), função helper `normalizarChaveLote(lote?: string | null): string` (`lote?.trim() ?? ''`), e campos `lote`, `saldoLoteAnterior`, `saldoLotePosterior` em `MovimentacaoEstoque`.
- `registrar-entrada.dto.ts`, `registrar-saida.dto.ts`, `registrar-ajuste.dto.ts`: adicionar `lote?: string` (`@IsOptional() @IsString() @MaxLength(60)`).
- `historico-movimentacao-filtro.dto.ts`: `extends PaginacaoQueryDto` + adicionar `lote?: string` (`@IsOptional() @IsString() @MaxLength(60)`).
- Criar `apps/api/src/models/estoque/estoque-filtro.dto.ts`: `EstoqueFiltroDto extends PaginacaoQueryDto` com `nome?: string`, `busca?: string`, `estoqueBaixo?: string` (aceitando `'true'`, `'1'`, `'false'`, `'0'`).
- `estoque-response.dto.ts`: atualizar `SaldoEstoqueResponseDto` (`limiteMinimoEstoque`, `lotes`, `calcularStatusEstoque(quantidadeAtual, limiteMinimoEstoque)` conforme spec), `MovimentacaoEstoqueResponseDto` (`lote`, `saldoLoteAnterior`, `saldoLotePosterior`), e adicionar `LoteEstoqueResponseDto` e `OpcaoProdutoEstoqueDto`.
- `domain.mappers.ts`: adicionar `itemEstoqueLoteToEntity` / `itemEstoqueLoteToModel` e mapear os 3 novos campos em `movimentacaoToEntity` / `movimentacaoToModel`.

- [ ] **Step 4: Implementar transações de lote e paginação SQL em `EstoqueRepository` e `FakeEstoqueRepository`**

Em `apps/api/src/repositories/estoque.repository.ts`:
- Injetar `@InjectRepository(ItemEstoqueLoteEntity)`, `@InjectRepository(ProdutoEntity)` e `DataSource`.
- `listarLotesPorProdutoIds(produtoIds: string[]): Promise<Map<string, ItemEstoqueLote[]>>` (1 query `WHERE produto_id IN (:...produtoIds) AND quantidade_atual > 0`, ordenando lotes nomeados `ASC` e `''` por último).
- `obterSaldoLote(produtoId: string, chaveLote: string): Promise<number>`: se existir linha em `item_estoque_lote`, retorna sua quantidade; senão, se `chaveLote === ''` e não existir nenhuma linha de lote para o produto, retorna o saldo legado de `item_estoque` (`0` caso contrário).
- `executarMovimentacaoAtomica(...)`: dentro de `dataSource.transaction(async (manager) => ...)`, garante inicialização de `item_estoque`, materializa saldo legado em `item_estoque_lote(produtoId, '', saldoAtual)` caso `item_estoque > 0` e não haja linhas de lote, atualiza `item_estoque_lote` (delta `+` ou `-`), atualiza `item_estoque` (total) e salva `movimentacao_estoque`.
- `consultarEstoquePaginado(filtros: { termo?: string; apenasEstoqueBaixo: boolean; page: number; limit: number })`:
  - `QueryBuilder` em `produto p LEFT JOIN item_estoque e ON e.produto_id = p.id`.
  - Filtro `termo` (`LOWER(p.nome) LIKE` ou `LOWER(p.codigo) LIKE`) e filtro `apenasEstoqueBaixo` (`COALESCE(e.quantidade_atual, 0) <= 0 OR (p.limite_minimo_estoque > 0 AND COALESCE(e.quantidade_atual, 0) <= p.limite_minimo_estoque)`).
  - Ordenação `p.nome ASC, p.id ASC`, `skip`/`take` + `COUNT` total.
  - Query de contagem global `totalEstoqueBaixo` (todos produtos com `p.situacao = 'Ativo'` e condição de estoque baixo).
  - Carrega `listarLotesPorProdutoIds` apenas para os `produtoId` da página atual (sintetizando lote legado `{ lote: null, quantidadeAtual }` se `quantidadeAtual > 0` e lista de lotes vazia).
- `listarOpcoesProdutos()`: query leve em `produto LEFT JOIN item_estoque` ordenada por `p.nome ASC, p.id ASC`.
- `listarMovimentacoesPaginado(filtros?: HistoricoMovimentacaoFiltroDto)`: aplica filtros existentes + `lote` (`LOWER(COALESCE(m.lote, '')) LIKE LOWER(:lote)`), ordena `m.data DESC, m.criado_em DESC, m.id DESC`, `skip`/`take` + `getManyAndCount()`.
- `removerSaldoProduto(produtoId)`: remove de `item_estoque_lote` e `item_estoque`.
- Espelhar os métodos acima em `FakeEstoqueRepository` (recebendo `produtos` ou suportando injeção/colaboração com `ProdutoRepository` no `EstoqueService`, ou passando uma interface limpa — ver nota abaixo!).

*Nota de design para manter `FakeEstoqueRepository` desacoplado de `FakeProdutoRepository` nos unit tests:*
`EstoqueService.consultarEstoque` pode chamar `this.estoqueRepository.consultarEstoquePaginado(...)` quando o repositório suporta a query SQL consolidada, ou melhor ainda: injetar `ProdutoEntity` apenas no `EstoqueRepository` real e em `FakeEstoqueRepository` permitir registrar/consultar ou passar `produtoRepository` no `EstoqueService`? Mais limpo e 100% testável:
- `EstoqueRepository` expõe `consultarEstoquePaginado(filtros)` (usando `produtoRepo` + `saldoRepo` + `loteRepo` no TypeORM) e `listarOpcoesProdutos()`.
- Em `apps/api/test/helpers/fake-repositories.ts`, `FakeEstoqueRepository` recebe `@Optional() @Inject(ProdutoRepository) private readonly fakeProdutoRepo?: FakeProdutoRepository` no construtor (o NestJS `TestingModule` já registra `ProdutoRepository -> FakeProdutoRepository` em `estoque.service.spec.ts` e `produto.service.spec.ts`!). Assim o `EstoqueService` tem zero código condicional para testes e chama direto `this.estoqueRepository.consultarEstoquePaginado(...)`!

- [ ] **Step 5: Atualizar `EstoqueService` e `EstoqueController`**

- `EstoqueService`:
  - `consultarEstoque(filtrosOuNome?: EstoqueFiltroDto | string, apenasEstoqueBaixo = false)` (suportando tanto o objeto `EstoqueFiltroDto` do controller quanto as chamadas legadas `consultarEstoque()`, `consultarEstoque('termo')` e `consultarEstoque(undefined, true)` de `IndicadoresService` e `estoque.service.spec.ts`) retorna `{ ...calcularPaginacao(total, page, limit), totalEstoqueBaixo, mensagem?, itens }`.
  - `consultarSaldoProduto(produtoId)` retorna `SaldoEstoqueResponseDto` com `lotes` (incluindo fallback legado).
  - `listarOpcoesProdutos()` retorna `OpcaoProdutoEstoqueDto[]`.
  - `registrarEntrada`, `registrarSaida`, `registrarAjuste`: normalizam `lote`, validam saldo do lote específico em saída e ajuste `Reduzir` (lançando `BadRequestException({ campo: 'quantidade', motivo: ..., saldoDisponivel: saldoLoteAnterior })`), herdam `lote` de `movimentacaoOrigemId` no ajuste quando omitido, e chamam `executarMovimentacaoAtomica(...)` gravando `lote`, `saldoAnterior`/`saldoPosterior` (total) e `saldoLoteAnterior`/`saldoLotePosterior` (lote).
  - `consultarHistorico(filtros?: HistoricoMovimentacaoFiltroDto)` usa `listarMovimentacoesPaginado` e retorna `{ ...calcularPaginacao(total, page, limit), mensagem?, movimentacoes }`.
- `EstoqueController`:
  - `GET /estoque` usa `@Query() filtros: EstoqueFiltroDto`.
  - `GET /estoque/produtos-opcoes` declarado **antes** de `@Get(':produtoId')`.
  - `GET /estoque/movimentacoes` continua com `@Query() filtros: HistoricoMovimentacaoFiltroDto`.

- [ ] **Step 6: Rodar toda a suíte backend para verificar aprovação**

Run: `pnpm --filter @art-decor/api test`
Expected: PASS em todas as suítes unitárias.

- [ ] **Step 7: Commit**

```bash
git add apps/api/src/entities/ apps/api/src/modules/produto.module.ts apps/api/src/models/estoque/ apps/api/src/mappers/domain.mappers.ts apps/api/src/repositories/estoque.repository.ts apps/api/src/services/estoque.service.ts apps/api/src/controllers/estoque.controller.ts apps/api/test/helpers/fake-repositories.ts apps/api/test/unit/services/estoque.service.spec.ts
git commit -m "feat(api): adiciona controle de lotes, alertas por limite minimo e paginacao em estoque"
```

---

### Task 4: Nomeação de Cálculos de Materiais (Backend)

**Files:**
- Modify: `apps/api/src/entities/calculo-materiais.entity.ts`
- Modify: `apps/api/src/models/calculo-materiais/calculo-materiais.model.ts`
- Modify: `apps/api/src/models/calculo-materiais/calcular-manual.dto.ts`
- Modify: `apps/api/src/models/calculo-materiais/interpretar-ia.dto.ts`
- Modify: `apps/api/src/models/calculo-materiais/recalcular.dto.ts`
- Modify: `apps/api/src/models/calculo-materiais/calculo-materiais-response.dto.ts`
- Modify: `apps/api/src/mappers/domain.mappers.ts`
- Modify: `apps/api/src/services/calculo-materiais.service.ts`
- Modify: `apps/api/test/unit/services/calculo-materiais.service.spec.ts`

**Interfaces:**
- Produces:
  - `CalculoMateriaisEntity.nome` (`varchar(120)`, `nullable: true`)
  - `CalculoMateriais.nome: string | null`
  - `CalcularManualDto.nome?: string` (`@IsOptional() @IsString() @MaxLength(120)`)
  - `InterpretarIaDto.nome?: string` (`@IsOptional() @IsString() @MaxLength(120)`)
  - `RecalcularDto.nome?: string` (`@IsOptional() @IsString() @MaxLength(120)`)
  - `CalculoMateriaisResponseDto.nome: string | null`

- [ ] **Step 1: Escrever os testes que falham em `calculo-materiais.service.spec.ts`**

Adicionar casos em `apps/api/test/unit/services/calculo-materiais.service.spec.ts`:
- `calcularManual` com `nome: '  Casa João - Sala  '` salva e retorna `nome === 'Casa João - Sala'`; sem `nome` retorna `nome === null`.
- `interpretarComIa` com `nome: 'Apartamento Maria'` salva e retorna `nome === 'Apartamento Maria'`.
- `recalcular` sem enviar `nome` (`undefined`) preserva o nome existente; enviando `nome: 'Novo Nome'` atualiza; enviando `nome: '   '` limpa para `null`.
- Validação de DTO rejeita `nome` com 121 caracteres (`MaxLength(120)`).

- [ ] **Step 2: Rodar o teste para confirmar falha**

Run: `pnpm --filter @art-decor/api test -- calculo-materiais.service.spec.ts`
Expected: FAIL.

- [ ] **Step 3: Implementar `nome` na entidade, model, DTOs, mapper e service**

- Adicionar coluna nullable `nome` (`varchar(120)`) em `CalculoMateriaisEntity`.
- Adicionar `nome: string | null` em `CalculoMateriais` e `CalculoMateriaisResponseDto`.
- Adicionar `nome?: string` (`@IsOptional() @IsString() @MaxLength(120)`) em `CalcularManualDto`, `InterpretarIaDto`, `RecalcularDto`.
- Atualizar `calculoToEntity` e `calculoToModel` em `domain.mappers.ts`.
- Em `CalculoMateriaisService`:
  - `calcularManual`: passa `nome: dto.nome?.trim() || null`.
  - `interpretarComIa`: passa `nome: dto.nome?.trim() || null`.
  - `recalcular`: `const nome = dto.nome !== undefined ? (dto.nome.trim() || null) : existente.nome;`.

- [ ] **Step 4: Rodar os testes e build do backend**

Run: `pnpm --filter @art-decor/api test; pnpm --filter @art-decor/api build`
Expected: PASS e build limpo.

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/entities/calculo-materiais.entity.ts apps/api/src/models/calculo-materiais/ apps/api/src/mappers/domain.mappers.ts apps/api/src/services/calculo-materiais.service.ts apps/api/test/unit/services/calculo-materiais.service.spec.ts
git commit -m "feat(api): permite nomear calculos de materiais"
```

---

### Task 5: Frontend — Paginação em Produtos, Orçamentos, Agenda e Usuários + Limite Mínimo em Produtos

**Files:**
- Create: `apps/web/src/app/shared/ui/pagination/paginacao-api.ts`
- Modify: `apps/web/src/app/features/produtos/produtos.api.ts`
- Modify: `apps/web/src/app/features/produtos/produtos.page.ts`
- Modify: `apps/web/src/app/features/produtos/produtos.page.html`
- Modify: `apps/web/src/app/features/orcamentos/orcamentos.api.ts`
- Modify: `apps/web/src/app/features/orcamentos/orcamentos.page.ts`
- Modify: `apps/web/src/app/features/orcamentos/orcamentos.page.html`
- Modify: `apps/web/src/app/features/agenda/agenda.api.ts`
- Modify: `apps/web/src/app/features/agenda/agenda.page.ts`
- Modify: `apps/web/src/app/features/agenda/agenda.page.html`
- Modify: `apps/web/src/app/features/usuarios/usuarios.api.ts`
- Modify: `apps/web/src/app/features/usuarios/usuarios.page.ts`
- Modify: `apps/web/src/app/features/usuarios/usuarios.page.html`
- Create: `apps/web/src/app/features/produtos/produtos.page.spec.ts`

**Interfaces:**
- Consumes: endpoints paginados das Tasks 1 e 2; componente `Pagination` (`apps/web/src/app/shared/ui/pagination/pagination.ts`).
- Produces:
  - `PaginacaoMetaDto` (`{ total: number; page: number; limit: number; totalPages: number }`)
  - `ProdutosApi.listar(filtros: { busca?: string; categoria?: string; situacao?: SituacaoProduto; page?: number; limit?: number })`
  - `OrcamentosApi.listar(f: { ..., page?: number; limit?: number })`
  - `AgendaApi.listar(f: { ..., page?: number; limit?: number })`
  - `UsuariosApi.listar(filtroOuOpts?: string | { filtro?: string; page?: number; limit?: number })` (preservando chamada `this.usuariosApi.listar(termo)` em `BuscaGlobalService`)

- [ ] **Step 1: Escrever o teste que falha em `produtos.page.spec.ts`**

Testar `ProdutosPage` com mock de `ProdutosApi` e `ActivatedRoute`:
- Envia `page: 1, limit: 10` no carregamento inicial e `page: 2, limit: 10` ao mudar `pagina` via `irParaPagina(2)`.
- Ao aplicar/limpar filtro estando na página 2, reseta `pagina` para `1` antes de chamar `api.listar` (Review Focus #5).
- Ao excluir o único item da página 2 (`total` cai de 11 para 10, `totalPages: 1`), recua `pagina` para `1` e recarrega (Review Focus #5).
- Ao salvar novo produto com `limiteMinimoEstoque: 15` (ou `0`), envia exatamente esse valor no payload de `api.criar`.

- [ ] **Step 2: Rodar testes do frontend para confirmar falha**

Run: `pnpm --filter @art-decor/web test`
Expected: FAIL em `produtos.page.spec.ts`.

- [ ] **Step 3: Criar `PaginacaoMetaDto` e atualizar os 4 serviços `.api.ts`**

- Criar `apps/web/src/app/shared/ui/pagination/paginacao-api.ts` com `PaginacaoMetaDto` e `PAGINA_TAMANHO_PADRAO = 10`.
- Atualizar `produtos.api.ts` (adicionar `limiteMinimoEstoque` em `ProdutoDto`, `CreateProdutoPayload`, `UpdateProdutoPayload`; adicionar `page`/`limit` em `listar` e estender `PaginacaoMetaDto` em `ProdutosListaDto`).
- Atualizar `orcamentos.api.ts`, `agenda.api.ts`, `usuarios.api.ts` para aceitar `page`/`limit` nos `HttpParams` e estender `PaginacaoMetaDto` nas interfaces `*ListaDto` (em `usuarios.api.ts`, aceitar `string | { filtro?: string; page?: number; limit?: number }` para manter `BuscaGlobalService` intacto).

- [ ] **Step 4: Integrar `app-pagination` nas 4 páginas e `limiteMinimoEstoque` em `ProdutosPage`**

Em cada uma das 4 páginas (`ProdutosPage`, `OrcamentosPage`, `AgendaPage`, `UsuariosPage`):
- Importar `Pagination` (`app-pagination`) no array `imports` do `@Component`.
- Adicionar signals `readonly pagina = signal(1)` e `readonly tamanhoPagina = PAGINA_TAMANHO_PADRAO` (e `readonly total = signal(0)` na `AgendaPage` que ainda não tinha).
- Conectar no template logo abaixo da listagem (quando `total() > 0`): `<app-pagination [totalItems]="total()" [pageSize]="tamanhoPagina" [page]="pagina()" (pageChange)="irParaPagina($event)" />`.
- Garantir reset `this.pagina.set(1)` ao aplicar filtro, limpar filtro, digitar busca com debounce (`orcamentos`, `agenda`, `usuarios`), mudar mês ou selecionar dia (`agenda`).
- Após exclusão (`produtos`, `orcamentos`, `agenda`), se a resposta retornar `itens.length === 0 && pagina() > 1 && total() > 0`, recuar `pagina.set(Math.max(1, res.totalPages))` e recarregar.
- Em `ProdutosPage`: adicionar controle `limiteMinimoEstoque: [30, [Validators.required, Validators.min(0)]]` no `form`, input numérico **"Limite mínimo de estoque"** no modal de criar/editar, e linha no modal de detalhes (`{{ p.limiteMinimoEstoque }} {{ p.unidadeMedida }}`).

- [ ] **Step 5: Rodar lint e testes do frontend**

Run: `pnpm --filter @art-decor/web lint; pnpm --filter @art-decor/web test`
Expected: PASS sem erros de TypeScript nem falhas no Karma/Jasmine.

- [ ] **Step 6: Commit**

```bash
git add apps/web/src/app/shared/ui/pagination/paginacao-api.ts apps/web/src/app/features/produtos/ apps/web/src/app/features/orcamentos/orcamentos.api.ts apps/web/src/app/features/orcamentos/orcamentos.page.ts apps/web/src/app/features/orcamentos/orcamentos.page.html apps/web/src/app/features/agenda/ apps/web/src/app/features/usuarios/
git commit -m "feat(web): integra paginacao backend em listagens e limite minimo em produtos"
```

---

### Task 6: Frontend — Tela de Estoque com Lotes, Limite Mínimo, Opções de Produtos e Paginação (Saldos + Histórico)

**Files:**
- Modify: `apps/web/src/app/features/estoque/estoque.api.ts`
- Modify: `apps/web/src/app/features/estoque/estoque.page.ts`
- Modify: `apps/web/src/app/features/estoque/estoque.page.html`
- Modify: `apps/web/src/app/features/estoque/estoque.page.css`
- Create: `apps/web/src/app/features/estoque/estoque.page.spec.ts`

**Interfaces:**
- Consumes: endpoints de Estoque da Task 3 (`GET /estoque`, `GET /estoque/produtos-opcoes`, `GET /estoque/:produtoId`, `GET /estoque/movimentacoes`, `POST /estoque/{entradas,saidas,ajustes}`); `Pagination` e `PaginacaoMetaDto` (Task 5).
- Produces:
  - `LoteEstoqueDto` (`{ lote: string | null; quantidadeAtual: number; atualizadoEm: string }`)
  - `OpcaoProdutoEstoqueDto` (`{ produtoId: string; codigo: string; nome: string; unidadeMedida: string; situacao: string; quantidadeAtual: number }`)
  - `EstoqueApi.listarOpcoesProdutos(): Observable<OpcaoProdutoEstoqueDto[]>`
  - `EstoqueApi.buscarSaldo(produtoId: string): Observable<SaldoEstoqueDto>`

- [ ] **Step 1: Escrever o teste que falha em `estoque.page.spec.ts`**

Testar `EstoquePage` com mocks de `EstoqueApi` e `ProdutosApi`:
- Carrega `listar({ page: 1, limit: 10 })` e `listarOpcoesProdutos()` no `ngOnInit`, usando `opcoesProdutos()` (não `itens()` paginados) nos seletores de Saída/Ajuste/Histórico.
- `filtrarBaixo()` estando na página 2 reseta `pagina` para `1` e envia `estoqueBaixo: true, page: 1, limit: 10` (Review Focus #5).
- Ao selecionar produto no modal de Saída, chama `buscarSaldo(produtoId)`, popula os lotes disponíveis e `saldoSaida()` retorna o saldo do **lote selecionado** (não a soma de todos os lotes); bloquear saída acima do saldo do lote.
- No modal de Histórico, envia `lote`, `page`, `limit` e formata `saldoAposTexto(m)` como `'5 (total: 25)'` quando `saldoLotePosterior !== null` e `'25'` quando `saldoLotePosterior === null`.

- [ ] **Step 2: Rodar testes do frontend para confirmar falha**

Run: `pnpm --filter @art-decor/web test`
Expected: FAIL em `estoque.page.spec.ts`.

- [ ] **Step 3: Atualizar `estoque.api.ts`**

- Atualizar `SaldoEstoqueDto` (adicionar `limiteMinimoEstoque: number`, `lotes: LoteEstoqueDto[]`), `EstoqueListaDto extends PaginacaoMetaDto`, `MovimentacaoDto` (adicionar `lote: string | null`, `saldoLoteAnterior: number | null`, `saldoLotePosterior: number | null`), `MovimentacoesListaDto extends PaginacaoMetaDto`.
- Atualizar `listar` (aceitando `page`, `limit`), `movimentacoes` (aceitando `lote`, `page`, `limit`), `entrada`/`saida` (aceitando `lote?: string`) e `ajuste` (aceitando `lote?: string` e `movimentacaoOrigemId?: string`).
- Adicionar `listarOpcoesProdutos()` (`GET /estoque/produtos-opcoes`) e `buscarSaldo(produtoId)` (`GET /estoque/${produtoId}`).

- [ ] **Step 4: Implementar lotes, limite mínimo e paginação dupla em `EstoquePage`**

- Importar `Pagination` em `EstoquePage`.
- Adicionar signals: `pagina`, `total`, `histPagina`, `histTotal`, `opcoesProdutos`, `lotesProdutoSelecionado` (carregado via `buscarSaldo(produtoId)` ao mudar `produtoId` nos modais de Entrada, Saída e Ajuste).
- `filtrarBaixo()` e busca por nome resetam `pagina.set(1)`; adicionar botão "Limpar filtro" quando `soBaixo()` ou `nome().trim()` estiver ativo.
- Listagem de Estoque (tabela + cards):
  - Mostrar `limiteMinimoEstoque` junto ao estoque atual ou em coluna dedicada (ex.: `mín. {{ item.limiteMinimoEstoque }} {{ item.unidadeMedida }}`).
  - Mostrar chips/lista dos lotes com saldo > 0 (ex.: `Lote A: 20 barra` · `Sem lote: 5 barra`).
  - Renderizar `<app-pagination>` abaixo da tabela/cards.
- Modal **Entrada**: campo texto **"Lote (opcional)"** com `<datalist>` dos lotes existentes do produto selecionado; envia `lote: v.lote.trim() || undefined`.
- Modal **Saída**: `<select>` de produto usa `opcoesProdutos()`; campo **"Lote"** (`<select>`) lista `lotesProdutoSelecionado()` (ex.: `LOTE-01 — 25 barra`, `Sem lote — 10 barra`, auto-selecionando quando houver apenas 1 lote); `saldoSaida()` lê o saldo do lote selecionado e limita `[attr.max]` e validação antes do envio.
- Modal **Ajuste**: `<select>` de produto usa `opcoesProdutos()`; para `Reduzir` usa `<select>` de lotes com saldo > 0 (exibindo saldo disponível do lote), para `Acrescentar` usa input texto com `<datalist>` dos lotes existentes; `ajustarDeHistorico(m)` já pré-preenche `lote` e `movimentacaoOrigemId: m.id`.
- Modal **Histórico**: `<select>` de produto usa `opcoesProdutos()`, adiciona filtro opcional por **Lote**, coluna **Lote** (`m.lote || 'Sem lote'`), coluna **Saldo após** usando `saldoAposTexto(m)` (`5 (total: 25)` ou `25` para legado), e `<app-pagination>` próprio (`histPagina` / `histTotal`), resetando `histPagina` para `1` ao filtrar/limpar.
- Recarregar `opcoesProdutos` junto com `carregar()` após registrar entrada/saída/ajuste.
- Estilizar os badges/chips de lotes e barra de paginação em `estoque.page.css` seguindo os tokens de `styles.css`.

- [ ] **Step 5: Rodar lint e testes do frontend**

Run: `pnpm --filter @art-decor/web lint; pnpm --filter @art-decor/web test`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add apps/web/src/app/features/estoque/
git commit -m "feat(web): adiciona controle de lotes, limite minimo e paginacao na tela de estoque"
```

---

### Task 7: Frontend — Nomeação de Cálculos na Calculadora e Exibição no Orçamento

**Files:**
- Modify: `apps/web/src/app/features/calculadora/calculos.api.ts`
- Modify: `apps/web/src/app/features/calculadora/calculadora.page.ts`
- Modify: `apps/web/src/app/features/calculadora/calculadora.page.html`
- Modify: `apps/web/src/app/features/orcamentos/orcamento-form.page.ts`
- Modify: `apps/web/src/app/features/orcamentos/orcamento-form.page.html`
- Create: `apps/web/src/app/features/calculadora/calculadora.page.spec.ts`
- Create: `apps/web/src/app/features/orcamentos/orcamento-form.page.spec.ts`

**Interfaces:**
- Consumes: `CalculoMateriaisResponseDto.nome` e payloads `nome?: string` da Task 4.
- Produces:
  - `CalculoDto.nome: string | null`
  - `OrcamentoFormPage.rotuloCalculo(c: CalculoDto): string`

- [ ] **Step 1: Escrever os testes que falham em `calculadora.page.spec.ts` e `orcamento-form.page.spec.ts`**

Em `calculadora.page.spec.ts`:
- Aba manual: preencher `nome: 'Casa João - Sala'`, largura, comprimento e submeter → afirma chamada a `api.manual` com `nome: 'Casa João - Sala'`.
- Aba IA: preencher `nome: 'Apto Maria'`, `textoLivre` e submeter → afirma chamada a `api.interpretar` com `nome: 'Apto Maria'`.
- Recalcular envia o `nome` atual da aba ativa em `api.recalcular`.

Em `orcamento-form.page.spec.ts`:
- `rotuloCalculo(c)` com `nome: 'Obra João'` retorna `'Obra João · PVC Branco · 20 m² · R$ 1.450,00'` (respeitando formatação `formatCurrency`).
- `rotuloCalculo(c)` com `nome: null` inclui acabamento, área, valor e data formatada (`formatDate(c.dataCalculo)`).

- [ ] **Step 2: Rodar testes do frontend para confirmar falha**

Run: `pnpm --filter @art-decor/web test`
Expected: FAIL nos dois novos specs.

- [ ] **Step 3: Atualizar `calculos.api.ts`, `CalculadoraPage` e `OrcamentoFormPage`**

- `calculos.api.ts`: adicionar `nome: string | null` em `CalculoDto` e `nome?: string` nos parâmetros de `manual`, `interpretar`, `recalcular`.
- `CalculadoraPage`:
  - Adicionar controle `nome: ['', Validators.maxLength(120)]` em `formManual` e `formTexto`.
  - Adicionar `<app-form-field label="Nome do cálculo (opcional)" ...>` com `placeholder="Ex.: Casa João - Sala e Cozinha"` e `maxlength="120"` no topo de ambas as abas no HTML.
  - Enviar `nome: v.nome.trim() || undefined` em `calcularManual()` e `interpretar()`; em `recalcular()`, enviar `nome: nomeAtual.trim()` (permitindo atualizar ou limpar nome ao recalcular).
  - No painel lateral `<aside class="estimate">`, exibir `r.nome` quando preenchido (ex.: subtítulo ou badge de nome logo abaixo do título "Lista de materiais").
- `OrcamentoFormPage`:
  - Importar `formatDate` de `../../core/format`.
  - Criar método `rotuloCalculo(c: CalculoDto): string`:
    - Se `c.nome?.trim()`: `${c.nome.trim()} · ${c.tipoAcabamento} · ${c.areaTotalM2} m² · ${this.money(c.valorEstimadoTotal)}`
    - Senão: `${c.tipoAcabamento} · ${c.areaTotalM2} m² · ${this.money(c.valorEstimadoTotal)} · ${formatDate(c.dataCalculo)}`
  - Usar `{{ rotuloCalculo(c) }}` no `<option>` de `<select id="calc">`.

- [ ] **Step 4: Rodar verificação completa do monorepo (API + Web)**

Run: `pnpm test; pnpm lint; pnpm build`
Expected: PASS completo em testes unitários, lint/typecheck e build de `@art-decor/api` e `@art-decor/web`.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/app/features/calculadora/ apps/web/src/app/features/orcamentos/orcamento-form.page.ts apps/web/src/app/features/orcamentos/orcamento-form.page.html apps/web/src/app/features/orcamentos/orcamento-form.page.spec.ts
git commit -m "feat(web): adiciona nome de calculo na calculadora e no seletor de orcamento"
```
