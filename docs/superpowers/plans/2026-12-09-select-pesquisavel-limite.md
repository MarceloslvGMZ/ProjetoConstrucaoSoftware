# Select Pesquisável com Limite de Linhas e Busca no Backend — Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Substituir os 6 `<select>` dinâmicos de Orçamento, Agenda e Estoque por um componente reutilizável `app-searchable-select` com busca interna e limite de 20 linhas, apoiado por busca, ordenação determinística, limite e hidratação em lote nos 4 endpoints correspondentes do backend.

**Architecture:** No backend (`apps/api`), cria-se `BuscaSeletorQueryDto` + envelope uniforme `{ itens, total, limit }` e convertem-se `GET /calculos-materiais`, `GET /orcamentos/aprovados-para-agendamento`, `GET /produtos/ativos` e `GET /estoque/produtos-opcoes` para `QueryBuilder` com `take(limit)`, `getManyAndCount()`, ordenação estável e carregamento em lote (`In(ids)`). No frontend (`apps/web`), cria-se o componente standalone `app-searchable-select` (`ControlValueAccessor`, busca com debounce de 250ms, `switchMap`, overlay `position: fixed` acima de `<app-dialog>`, suporte a `selectedOption` pré-preenchida e teclado/ARIA) e integra-se nas 3 telas.

**Tech Stack:** NestJS 11, TypeORM 0.3, PostgreSQL, class-validator/class-transformer, Jest 30 · Angular 20 standalone (signals, Reactive Forms, RxJS 7, CSS puro), Jasmine/Karma.

**Spec:** `docs/superpowers/specs/2026-12-09-select-pesquisavel-limite-design.md`

## Global Constraints

- Sem bibliotecas externas de UI no frontend (`apps/web/package.json` não adiciona pacotes).
- Sem alterações de schema no banco de dados.
- `apps/api/src/main.ts` usa `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })`: todos os query params (`busca`, `limit`) devem estar declarados com decorators `class-validator`/`class-transformer`.
- Limite padrão dos seletores: `20`; limite máximo: `100`; debounce no frontend: `250ms`.
- Os 4 endpoints de seleção retornam exatamente `{ itens: T[], total: number, limit: number }`.
- Os 17 `<select>` fixos e os `<select>` de Lote no Estoque (`#sai-lote`, `#aj-lote`) permanecem como `<select>` nativos.
- Overlay do dropdown usa `position: fixed` com `z-index: 60` (acima de `.dialog-root` que usa `z-index: 40`) e abre para cima quando não há espaço abaixo na viewport.
- `apps/api/test/helpers/fake-repositories.ts` deve espelhar todos os novos métodos dos repositórios reais.

## Review Focus

1. **Valor pré-selecionado fora dos 20 primeiros resultados** (editar orçamento com cálculo antigo ou abrir Ajuste/Histórico de produto fora do top 20 alfabético): o campo fechado deve mostrar o rótulo completo via `selectedOption`, nunca vazio ou UUID → testado nas Tasks 3, 4 e 6.
2. **Respostas assíncronas fora de ordem (race condition ao digitar rápido):** resposta lenta de um termo anterior não pode sobrescrever o resultado de um termo mais recente → testado via `switchMap` na Task 3.
3. **Busca por número de orçamento com prefixo `#` ou `#ORC-`:** digitar `#1005` ou `#ORC-1005` deve encontrar o orçamento `1005` → testado na Task 1.
4. **Validação estrita de `BuscaSeletorQueryDto` (`forbidNonWhitelisted`):** `limit=0`, `limit=101`, `limit=abc` ou campo desconhecido falham na validação; `busca=""` ou sem params passam com padrão `limit=20` → testado na Task 1.
5. **Falha de rede dentro do dropdown + recuperação:** erro na busca exibe mensagem dentro do painel e botão **"Tentar novamente"** que refaz a requisição sem travar o formulário → testado na Task 3.

---

## Mapa de Arquivos

- **Criar (Backend):**
  - `apps/api/src/models/common/busca-seletor-query.dto.ts` — DTO e helper de busca/limite de seletores (`BuscaSeletorQueryDto`, `SeletorResultado<T>`, `normalizarBuscaSeletor`).
  - `apps/api/test/unit/models/busca-seletor-query.dto.spec.ts` — validação estrita (`whitelist`/`forbidNonWhitelisted`) e normalização.
- **Modificar (Backend):**
  - `apps/api/src/repositories/calculo-materiais.repository.ts`, `apps/api/src/services/calculo-materiais.service.ts`, `apps/api/src/controllers/calculo-materiais.controller.ts`
  - `apps/api/src/repositories/orcamento.repository.ts`, `apps/api/src/services/orcamento.service.ts`, `apps/api/src/controllers/orcamento.controller.ts`
  - `apps/api/src/repositories/produto.repository.ts`, `apps/api/src/services/produto.service.ts`, `apps/api/src/controllers/produto.controller.ts`
  - `apps/api/src/repositories/estoque.repository.ts`, `apps/api/src/services/estoque.service.ts`, `apps/api/src/controllers/estoque.controller.ts`
  - `apps/api/test/helpers/fake-repositories.ts`
  - `apps/api/test/unit/services/calculo-materiais.service.spec.ts`, `orcamento.service.spec.ts`, `produto.service.spec.ts`, `estoque.service.spec.ts`
- **Criar (Frontend):**
  - `apps/web/src/app/shared/ui/searchable-select/seletor-api.ts` — tipos e helper de `HttpParams` para seletores.
  - `apps/web/src/app/shared/ui/searchable-select/searchable-select.ts`, `.html`, `.css`, `.spec.ts` — componente reutilizável `app-searchable-select`.
  - `apps/web/src/app/features/agenda/agenda.page.spec.ts` — testes da integração do seletor de orçamento aprovado na Agenda.
- **Modificar (Frontend):**
  - `apps/web/src/app/features/calculadora/calculos.api.ts`
  - `apps/web/src/app/features/orcamentos/orcamentos.api.ts`, `orcamento-form.page.ts`, `orcamento-form.page.html`, `orcamento-form.page.spec.ts`
  - `apps/web/src/app/features/agenda/agenda.page.ts`, `agenda.page.html`
  - `apps/web/src/app/features/produtos/produtos.api.ts`
  - `apps/web/src/app/features/estoque/estoque.api.ts`, `estoque.page.ts`, `estoque.page.html`, `estoque.page.spec.ts`

---

### Task 1: Backend — `BuscaSeletorQueryDto`, `GET /calculos-materiais` e `GET /orcamentos/aprovados-para-agendamento`

**Files:**
- Create: `apps/api/src/models/common/busca-seletor-query.dto.ts`
- Create: `apps/api/test/unit/models/busca-seletor-query.dto.spec.ts`
- Modify: `apps/api/src/repositories/calculo-materiais.repository.ts`
- Modify: `apps/api/src/services/calculo-materiais.service.ts`
- Modify: `apps/api/src/controllers/calculo-materiais.controller.ts`
- Modify: `apps/api/src/repositories/orcamento.repository.ts`
- Modify: `apps/api/src/services/orcamento.service.ts`
- Modify: `apps/api/src/controllers/orcamento.controller.ts`
- Modify: `apps/api/test/helpers/fake-repositories.ts`
- Modify: `apps/api/test/unit/services/calculo-materiais.service.spec.ts`
- Modify: `apps/api/test/unit/services/orcamento.service.spec.ts`

**Interfaces:**
- Consumes: `CalculoMateriaisEntity`, `ComodoCalculoEntity`, `ItemCalculoEntity`, `OrcamentoEntity`, `ItemOrcamentoEntity`, `OrcamentoHistoricoEntity`.
- Produces:
  - `SELETOR_LIMITE_PADRAO = 20`, `SELETOR_LIMITE_MAXIMO = 100`
  - `BuscaSeletorQueryDto { busca?: string; limit?: number }`
  - `SeletorResultado<T> = { itens: T[]; total: number; limit: number }`
  - `normalizarBuscaSeletor(dto?: BuscaSeletorQueryDto): { busca?: string; limit: number }`
  - `CalculoMateriaisRepository.buscarParaSeletor(filtros?: BuscaSeletorQueryDto): Promise<{ itens: CalculoMateriais[]; total: number }>`
  - `CalculoMateriaisService.listar(filtros?: BuscaSeletorQueryDto): Promise<SeletorResultado<CalculoMateriaisResponseDto>>`
  - `OrcamentoRepository.buscarAprovadosParaAgendamento(filtros?: BuscaSeletorQueryDto): Promise<{ itens: Orcamento[]; total: number }>`
  - `OrcamentoService.listarAprovadosParaAgendamento(filtros?: BuscaSeletorQueryDto): Promise<SeletorResultado<OrcamentoResponseDto>>`

- [ ] **Step 1: Escrever testes que falham para `BuscaSeletorQueryDto`, `CalculoMateriaisService.listar` e `OrcamentoService.listarAprovadosParaAgendamento`**

Em `apps/api/test/unit/models/busca-seletor-query.dto.spec.ts`:
```ts
import { ValidationPipe } from '@nestjs/common';
import {
  BuscaSeletorQueryDto,
  SELETOR_LIMITE_PADRAO,
  normalizarBuscaSeletor,
} from '../../../src/models/common/busca-seletor-query.dto';

describe('BuscaSeletorQueryDto', () => {
  const pipe = new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  });

  it('aceita vazio ou busca em branco e normaliza limit padrao para 20', async () => {
    const dto = await pipe.transform(
      { busca: '   ' },
      { type: 'query', metatype: BuscaSeletorQueryDto },
    );
    expect(normalizarBuscaSeletor(dto)).toEqual({
      busca: undefined,
      limit: SELETOR_LIMITE_PADRAO,
    });
  });

  it('rejeita limit 0, 101, nao numerico e campo extra nao permitido', async () => {
    await expect(
      pipe.transform({ limit: '0' }, { type: 'query', metatype: BuscaSeletorQueryDto }),
    ).rejects.toThrow();
    await expect(
      pipe.transform({ limit: '101' }, { type: 'query', metatype: BuscaSeletorQueryDto }),
    ).rejects.toThrow();
    await expect(
      pipe.transform({ limit: 'abc' }, { type: 'query', metatype: BuscaSeletorQueryDto }),
    ).rejects.toThrow();
    await expect(
      pipe.transform({ extra: 'x' }, { type: 'query', metatype: BuscaSeletorQueryDto }),
    ).rejects.toThrow();
  });
});
```

Em `apps/api/test/unit/services/calculo-materiais.service.spec.ts`, adicionar testes para `service.listar({ busca, limit })`:
- cria 25 cálculos com datas distintas e nomes variados;
- `listar()` retorna `itens.length === 20`, `total === 25`, `limit === 20`, ordenados por `dataCalculo DESC, id DESC`;
- `listar({ busca: 'cozinha', limit: 5 })` filtra por `nome`, `tipoAcabamento`, `descricaoAmbientes` ou `tipoServico` (case-insensitive) e retorna `total` real dos filtrados + `itens.length <= 5`.

Em `apps/api/test/unit/services/orcamento.service.spec.ts`:
- atualizar o teste existente de `listarAprovadosParaAgendamento()` para ler `disponiveis.itens` e verificar `disponiveis.total` e `disponiveis.limit`;
- adicionar teste verificando: filtro SQL/fake apenas `Aprovado` + `!possuiAgendamento`, ordenação `numero DESC, id DESC`, limite aplicado com `total` real, e busca por nome do cliente, `#<numero>` e `#ORC-<numero>` (ex.: `#1002` e `#ORC-1002` encontrando o orçamento `1002`).

- [ ] **Step 2: Rodar os testes para confirmar falha**

Run: `pnpm --filter @art-decor/api test -- busca-seletor-query.dto.spec.ts calculo-materiais.service.spec.ts orcamento.service.spec.ts`
Expected: FAIL (módulo `busca-seletor-query.dto` não existe e retornos ainda são arrays).

- [ ] **Step 3: Criar `apps/api/src/models/common/busca-seletor-query.dto.ts`**

Implementar `SELETOR_LIMITE_PADRAO = 20`, `SELETOR_LIMITE_MAXIMO = 100`, `BuscaSeletorQueryDto` (`busca?: string` com `@IsOptional()`, `@IsString()`, `@MaxLength(120)` e `limit?: number` com `@IsOptional()`, `@Type(() => Number)`, `@IsInt()`, `@Min(1)`, `@Max(SELETOR_LIMITE_MAXIMO)`), `SeletorResultado<T>` e `normalizarBuscaSeletor(dto?)`.

- [ ] **Step 4: Implementar `buscarParaSeletor` em `CalculoMateriaisRepository` + atualizar Service, Controller e `FakeCalculoMateriaisRepository`**

- `CalculoMateriaisRepository.buscarParaSeletor(filtros?: BuscaSeletorQueryDto)`:
  - `QueryBuilder('c')` com `ILIKE :busca` em `c.nome`, `c.tipo_acabamento`, `c.descricao_ambientes` e `c.tipo_servico` quando `busca` estiver presente.
  - `orderBy('c.dataCalculo', 'DESC').addOrderBy('c.id', 'DESC').take(limit).getManyAndCount()`.
  - Hidratação em lote (`hydrateMany(rows)`): se `rows.length === 0`, retorna `[]`; senão faz 2 queries com `In(ids)` (`comodoRepo.find` e `itemRepo.find`) e agrupa em `Map<string, ...>` por `calculoId`.
- `CalculoMateriaisService.listar(filtros?: BuscaSeletorQueryDto): Promise<SeletorResultado<CalculoMateriaisResponseDto>>`.
- `CalculoMateriaisController.listar(@Query() filtros: BuscaSeletorQueryDto)`.
- `FakeCalculoMateriaisRepository.buscarParaSeletor(filtros?)` espelhando o filtro, ordenação `dataCalculo DESC, id DESC` e `slice(0, limit)`.

- [ ] **Step 5: Implementar `buscarAprovadosParaAgendamento` em `OrcamentoRepository` + atualizar Service, Controller e `FakeOrcamentoRepository`**

- `OrcamentoRepository.buscarAprovadosParaAgendamento(filtros?: BuscaSeletorQueryDto)`:
  - `QueryBuilder('o')` com `.where('o.situacao = :situacao', { situacao: SituacaoOrcamento.APROVADO }).andWhere('o.possui_agendamento = false')`.
  - Quando `busca` estiver presente, extrair termo numérico normalizado removendo prefixo opcional `^#?(?:orc-)?` (case-insensitive) para comparar em `CAST(o.numero AS TEXT) ILIKE :buscaNumero`, combinado via `OR` com `o.cliente_nome ILIKE :busca`, `o.tipo_servico ILIKE :busca`, `o.cliente_endereco_obra ILIKE :busca`.
  - `orderBy('o.numero', 'DESC').addOrderBy('o.id', 'DESC').take(limit).getManyAndCount()`.
  - Hidratação em lote (`hydrateMany(rows)`): 2 queries com `In(ids)` (`itemRepo.find` e `historicoRepo.find` ordenado por `dataHora ASC`).
- `OrcamentoService.listarAprovadosParaAgendamento(filtros?: BuscaSeletorQueryDto): Promise<SeletorResultado<OrcamentoResponseDto>>`.
- `OrcamentoController.listarAprovadosParaAgendamento(@Query() filtros: BuscaSeletorQueryDto)`.
- `FakeOrcamentoRepository.buscarAprovadosParaAgendamento(filtros?)` espelhando as mesmas regras.

- [ ] **Step 6: Rodar testes da Task 1 para verificar aprovação**

Run: `pnpm --filter @art-decor/api test -- busca-seletor-query.dto.spec.ts calculo-materiais.service.spec.ts orcamento.service.spec.ts`
Expected: PASS em todos os testes.

- [ ] **Step 7: Commit**

```powershell
git add apps/api/src/models/common/busca-seletor-query.dto.ts apps/api/src/repositories/calculo-materiais.repository.ts apps/api/src/services/calculo-materiais.service.ts apps/api/src/controllers/calculo-materiais.controller.ts apps/api/src/repositories/orcamento.repository.ts apps/api/src/services/orcamento.service.ts apps/api/src/controllers/orcamento.controller.ts apps/api/test/helpers/fake-repositories.ts apps/api/test/unit/models/busca-seletor-query.dto.spec.ts apps/api/test/unit/services/calculo-materiais.service.spec.ts apps/api/test/unit/services/orcamento.service.spec.ts
git commit -m "feat(api): adicionar busca, limite e lote nos seletores de calculos e orcamentos aprovados"
```

---

### Task 2: Backend — `GET /produtos/ativos` e `GET /estoque/produtos-opcoes` com busca, ordenação, limite e saldos em lote

**Files:**
- Modify: `apps/api/src/repositories/estoque.repository.ts`
- Modify: `apps/api/src/services/estoque.service.ts`
- Modify: `apps/api/src/controllers/estoque.controller.ts`
- Modify: `apps/api/src/repositories/produto.repository.ts`
- Modify: `apps/api/src/services/produto.service.ts`
- Modify: `apps/api/src/controllers/produto.controller.ts`
- Modify: `apps/api/test/helpers/fake-repositories.ts`
- Modify: `apps/api/test/unit/services/produto.service.spec.ts`
- Modify: `apps/api/test/unit/services/estoque.service.spec.ts`

**Interfaces:**
- Consumes: `BuscaSeletorQueryDto`, `SeletorResultado<T>`, `normalizarBuscaSeletor` (da Task 1).
- Produces:
  - `EstoqueRepository.obterSaldosPorProdutoIds(produtoIds: string[]): Promise<Map<string, number>>`
  - `EstoqueRepository.listarOpcoesProdutos(filtros?: BuscaSeletorQueryDto): Promise<SeletorResultado<OpcaoProdutoEstoqueDto>>`
  - `EstoqueService.listarOpcoesProdutos(filtros?: BuscaSeletorQueryDto): Promise<SeletorResultado<OpcaoProdutoEstoqueDto>>`
  - `ProdutoRepository.buscarAtivosParaSeletor(filtros?: BuscaSeletorQueryDto): Promise<{ itens: Produto[]; total: number }>`
  - `ProdutoService.listarAtivos(filtros?: BuscaSeletorQueryDto): Promise<SeletorResultado<ProdutoResponseDto>>`

- [ ] **Step 1: Escrever/atualizar testes que falham em `produto.service.spec.ts` e `estoque.service.spec.ts`**

Em `apps/api/test/unit/services/produto.service.spec.ts`:
- atualizar os testes existentes de `listarAtivos()` (linhas ~414 e ~432) para ler `.itens`;
- adicionar teste verificando: cria 25 produtos ativos e 1 inativo; `listarAtivos()` retorna `itens.length === 20`, `total === 25`, `limit === 20`, ordenados por `nome ASC, id ASC`, excluindo inativos; `listarAtivos({ busca: 'COD-23', limit: 5 })` localiza por código ou nome e retorna `saldoEstoque` e `historico` preservados.

Em `apps/api/test/unit/services/estoque.service.spec.ts`:
- atualizar o teste existente de `listarOpcoesProdutos()` (linha ~680) para ler `.itens`;
- adicionar teste verificando: `listarOpcoesProdutos({ busca, limit })` mantém produtos ativos **e inativos**, filtra por `nome` ou `codigo`, ordena por `nome ASC, id ASC`, aplica `limit` e retorna `total` geral dos filtrados com `quantidadeAtual` correta.

- [ ] **Step 2: Rodar os testes para confirmar falha**

Run: `pnpm --filter @art-decor/api test -- produto.service.spec.ts estoque.service.spec.ts`
Expected: FAIL (assinaturas ainda retornam arrays sem filtro/limite).

- [ ] **Step 3: Implementar `obterSaldosPorProdutoIds` e `listarOpcoesProdutos` com busca e limite em `EstoqueRepository` + Service, Controller e `FakeEstoqueRepository`**

- `EstoqueRepository.obterSaldosPorProdutoIds(produtoIds: string[]): Promise<Map<string, number>>`: retorna `Map` vazio se `produtoIds.length === 0`; caso contrário usa `saldoRepo.find({ where: { produtoId: In(produtoIds) }, select: ['produtoId', 'quantidadeAtual'] })`.
- `EstoqueRepository.listarOpcoesProdutos(filtros?: BuscaSeletorQueryDto)`:
  - `QueryBuilder('p')` selecionando `['p.id', 'p.codigo', 'p.nome', 'p.unidadeMedida', 'p.situacao']`.
  - Se `busca` presente: `where('(p.nome ILIKE :busca OR p.codigo ILIKE :busca)', { busca: \`%${busca}%\` })`.
  - `orderBy('p.nome', 'ASC').addOrderBy('p.id', 'ASC').take(limit).getManyAndCount()`.
  - Usa `obterSaldosPorProdutoIds(ids)` apenas para os produtos retornados e retorna `{ itens, total, limit }`.
- `EstoqueService.listarOpcoesProdutos(filtros?: BuscaSeletorQueryDto)` e `EstoqueController.listarOpcoesProdutos(@Query() filtros: BuscaSeletorQueryDto)`.
- Atualizar `FakeEstoqueRepository` com `obterSaldosPorProdutoIds` e `listarOpcoesProdutos(filtros?)`.

- [ ] **Step 4: Implementar `buscarAtivosParaSeletor` em `ProdutoRepository` + atualizar Service, Controller e `FakeProdutoRepository`**

- `ProdutoRepository.buscarAtivosParaSeletor(filtros?: BuscaSeletorQueryDto)`:
  - `QueryBuilder('p')` com `.where('p.situacao = :situacao', { situacao: SituacaoProduto.ATIVO })`.
  - Se `busca` presente: `.andWhere('(p.nome ILIKE :busca OR p.codigo ILIKE :busca)', { busca: \`%${busca}%\` })`.
  - `orderBy('p.nome', 'ASC').addOrderBy('p.id', 'ASC').take(limit).getManyAndCount()`.
  - Hidratar `historico` em lote via `historicoRepo.find({ where: { produtoId: In(ids) }, order: { dataHora: 'ASC' } })` apenas para os `≤ limit` produtos retornados (sem N+1).
- `ProdutoService.listarAtivos(filtros?: BuscaSeletorQueryDto)`:
  - Chama `produtoRepository.buscarAtivosParaSeletor(filtros)` e `estoqueRepository.obterSaldosPorProdutoIds(ids)`.
  - Retorna `{ itens: itens.map((p) => ProdutoResponseDto.fromModel(p, saldosMap.get(p.id) ?? 0)), total, limit }`.
- `ProdutoController.listarAtivos(@Query() filtros: BuscaSeletorQueryDto)`.
- Atualizar `FakeProdutoRepository.buscarAtivosParaSeletor(filtros?)`.

- [ ] **Step 5: Rodar toda a suíte unitária e build do backend**

Run: `pnpm --filter @art-decor/api test; if ($LASTEXITCODE -eq 0) { pnpm --filter @art-decor/api build }`
Expected: PASS em todas as suites Jest e build sem erros TypeScript.

- [ ] **Step 6: Commit**

```powershell
git add apps/api/src/repositories/estoque.repository.ts apps/api/src/services/estoque.service.ts apps/api/src/controllers/estoque.controller.ts apps/api/src/repositories/produto.repository.ts apps/api/src/services/produto.service.ts apps/api/src/controllers/produto.controller.ts apps/api/test/helpers/fake-repositories.ts apps/api/test/unit/services/produto.service.spec.ts apps/api/test/unit/services/estoque.service.spec.ts
git commit -m "feat(api): adicionar busca, limite e saldos em lote nos seletores de produtos"
```

---

### Task 3: Frontend — Componente Reutilizável `app-searchable-select`

**Files:**
- Create: `apps/web/src/app/shared/ui/searchable-select/seletor-api.ts`
- Create: `apps/web/src/app/shared/ui/searchable-select/searchable-select.ts`
- Create: `apps/web/src/app/shared/ui/searchable-select/searchable-select.html`
- Create: `apps/web/src/app/shared/ui/searchable-select/searchable-select.css`
- Create: `apps/web/src/app/shared/ui/searchable-select/searchable-select.spec.ts`

**Interfaces:**
- Consumes: `styles.css` CSS tokens (`--color-surface`, `--color-border`, `--color-text`, `--color-text-muted`, `--color-attention`, `--radius-control`), `.field--invalid` de `form-field`.
- Produces:
  - `seletor-api.ts`:
    - `SELETOR_LIMITE_PADRAO = 20`
    - `SeletorRespostaDto<T> { itens: T[]; total: number; limit: number }`
    - `SeletorQuery { busca?: string; limit?: number }`
    - `aplicarParamsSeletor(params: HttpParams, query?: SeletorQuery): HttpParams`
  - `SearchableSelectOption<T = unknown> { value: string; label: string; sublabel?: string; data?: T }`
  - `SearchableSelectResult<T = unknown> { items: SearchableSelectOption<T>[]; total: number }`
  - `SearchableSelect<T = unknown>` (`selector: 'app-searchable-select'`, `NG_VALUE_ACCESSOR`):
    - Inputs: `inputId`, `placeholder = 'Selecione'`, `searchPlaceholder = 'Buscar…'`, `allowClear = false`, `clearLabel = 'Limpar'`, `selectedOption: SearchableSelectOption<T> | null = null`, `loadOptions: (termo: string) => Observable<SearchableSelectResult<T>>`, `debounceMs = 250`, `emptyText = 'Nenhum item disponível'`, `noResultsText = 'Nenhum resultado encontrado'`
    - Output: `selectionChange = output<SearchableSelectOption<T> | null>()`

- [ ] **Step 1: Escrever testes unitários em `searchable-select.spec.ts`**

Cobrir em `apps/web/src/app/shared/ui/searchable-select/searchable-select.spec.ts` (com `fakeAsync`/`tick` para debounce e `Subject` controlado para concorrência):
1. **Abertura sob demanda e rodapé de limite:** ao abrir o botão trigger, chama `loadOptions('')` uma vez, foca o campo de busca e, quando `total: 85` e `items.length: 20`, renderiza `"Mostrando 20 de 85 — digite para filtrar"`.
2. **Debounce e `switchMap` (race condition):** digitar `"p"` (aguarda 250ms, dispara req1 pendente) e depois `"pvc"` (aguarda 250ms, dispara req2); req2 resolve primeiro com `[PVC]` e depois req1 resolve tarde com `[Antigo]` → lista permanece exibindo apenas `[PVC]`.
3. **Valor pré-selecionado fora dos 20 primeiros (`selectedOption`):** `FormControl` inicializado com `'id-99'` e `[selectedOption]="{ value: 'id-99', label: 'Cálculo Antigo' }"` exibe `'Cálculo Antigo'` no trigger fechado mesmo sem abrir nem chamar `loadOptions`.
4. **Seleção, `ControlValueAccessor` e `selectionChange`:** clicar numa opção atualiza o `FormControl`, emite `selectionChange` com `option` (incluindo `data`), fecha o painel e exibe `option.label` no trigger.
5. **Limpar (`allowClear`):** com `allowClear = true` e `clearLabel = 'Todos'`, acionar a opção de limpar define `''` no `FormControl`, emite `selectionChange(null)` e mostra o placeholder.
6. **Erro de rede + botão "Tentar novamente":** quando `loadOptions` emite `throwError`, mostra mensagem de erro no painel e botão `Tentar novamente`; clicar repete `loadOptions` com o termo atual e renderiza as opções ao recuperar.
7. **Navegação por teclado e estado `disabled`:** `ArrowDown` + `Enter` seleciona a opção destacada; `Escape` fecha o painel; `control.disable()` desabilita o trigger e impede abertura.

- [ ] **Step 2: Rodar o teste para confirmar falha**

Run: `pnpm --filter @art-decor/web test -- --include='src/app/shared/ui/searchable-select/searchable-select.spec.ts'`
Expected: FAIL (arquivos do componente ainda não existem).

- [ ] **Step 3: Criar `seletor-api.ts` e implementar `app-searchable-select`**

- Em `seletor-api.ts`: implementar `SELETOR_LIMITE_PADRAO = 20`, `SeletorRespostaDto<T>`, `SeletorQuery`, `aplicarParamsSeletor` (envia `busca` se `trim()` não vazio e `limit` padrão `20` quando omitido).
- Em `searchable-select.ts` / `.html` / `.css`:
  - Implementar `ControlValueAccessor` (`NG_VALUE_ACCESSOR`) com suporte a `disabled` e `markAsTouched` ao fechar.
  - Estado reativo com signals: `aberto`, `termo`, `carregando`, `erro`, `opcoes`, `total`, `indiceAtivo`, `valorAtual`, `opcaoLocalSelecionada`, `estiloPainel` (`top`/`bottom`, `left`, `width`, `maxHeight`).
  - Rótulo exibido no trigger: se `valorAtual()` vazio → `placeholder()`; senão prioriza `opcaoLocalSelecionada` (se `value === valorAtual()`), depois `selectedOption()` (se `value === valorAtual()`), depois busca em `opcoes()`, evitando exibir UUID cru.
  - Stream de busca com `Subject<string>` + `debounceTime(this.debounceMs())` (mas abertura inicial e botão "Tentar novamente" disparam imediatamente sem esperar debounce) + `switchMap` com `catchError`.
  - Posicionamento `position: fixed; z-index: 60` via `getBoundingClientRect()` do botão trigger: calcula espaço disponível abaixo (`window.innerHeight - rect.bottom - 12`); se menor que `240px` e houver mais espaço acima, posiciona acima do trigger. Recalcula/fecha em `window` `resize` e `scroll` fora do próprio painel (usando capture listener e checando `!painelEl.contains(event.target)`).
  - ARIA: botão trigger com `[id]="inputId()"`, `role="combobox"`, `[attr.aria-expanded]="aberto()"`, `[attr.aria-controls]="listboxId"`, lista com `role="listbox"`, opções com `role="option"` e `[attr.aria-selected]`.
  - CSS compatível com o design system de `styles.css` (altura `2.85rem`, fundo `#f5f5f5`, borda `var(--color-border)`, borda de erro quando ancestral tem `.field--invalid`).

- [ ] **Step 4: Rodar testes do componente**

Run: `pnpm --filter @art-decor/web test -- --include='src/app/shared/ui/searchable-select/searchable-select.spec.ts'`
Expected: PASS em todos os testes do `SearchableSelect`.

- [ ] **Step 5: Commit**

```powershell
git add apps/web/src/app/shared/ui/searchable-select/
git commit -m "feat(web): criar componente reutilizavel app-searchable-select"
```

---

### Task 4: Frontend — Integração na Tela de Orçamento (`orcamento-form.page`)

**Files:**
- Modify: `apps/web/src/app/features/calculadora/calculos.api.ts`
- Modify: `apps/web/src/app/features/orcamentos/orcamento-form.page.ts`
- Modify: `apps/web/src/app/features/orcamentos/orcamento-form.page.html`
- Modify: `apps/web/src/app/features/orcamentos/orcamento-form.page.spec.ts`

**Interfaces:**
- Consumes: `SearchableSelect`, `SearchableSelectOption`, `SearchableSelectResult`, `SeletorQuery`, `SeletorRespostaDto`, `aplicarParamsSeletor` (da Task 3).
- Produces:
  - `CalculosApi.listar(opts?: SeletorQuery): Observable<SeletorRespostaDto<CalculoDto>>`
  - `OrcamentoFormPage.carregarCalculos: (termo: string) => Observable<SearchableSelectResult<CalculoDto>>`
  - `OrcamentoFormPage.calculoSelecionadoOpcao: Signal<SearchableSelectOption<CalculoDto> | null>`

- [ ] **Step 1: Atualizar e adicionar testes em `orcamento-form.page.spec.ts`**

Atualizar o mock `calculosApiSpy.listar` para retornar `of({ itens: [], total: 0, limit: 20 })` e adicionar testes verificando:
1. `ngOnInit` **não** chama `calculosApi.listar()` antecipadamente ao abrir a tela.
2. Ao abrir o `app-searchable-select` de cálculo e digitar `'Obra'`, chama `calculosApi.listar({ busca: 'Obra', limit: 20 })` e selecionando uma opção chama `calculosApi.buscar(id)` e atualiza `valorMaoDeObra`.
3. Em modo edição / retorno com `?calculoId=calc-antigo` (quando `calculosApi.buscar('calc-antigo')` retorna o cálculo), `calculoSelecionadoOpcao()` e o trigger fechado exibem `rotuloCalculo(calculo)` mesmo sem `calculosApi.listar` tê-lo retornado.

- [ ] **Step 2: Rodar os testes de `orcamento-form.page.spec.ts` para confirmar falha**

Run: `pnpm --filter @art-decor/web test -- --include='src/app/features/orcamentos/orcamento-form.page.spec.ts'`
Expected: FAIL (ainda usa `<select>` nativo e `listar()` em `ngOnInit`).

- [ ] **Step 3: Atualizar `CalculosApi`, `orcamento-form.page.ts` e `orcamento-form.page.html`**

- Em `calculos.api.ts`: alterar `listar(opts: SeletorQuery = {}): Observable<SeletorRespostaDto<CalculoDto>>` usando `aplicarParamsSeletor(new HttpParams(), opts)`.
- Em `orcamento-form.page.ts`:
  - Importar `SearchableSelect`, `SearchableSelectOption`, `SearchableSelectResult`, `SELETOR_LIMITE_PADRAO`.
  - Remover `readonly calculos = signal<CalculoDto[]>([])` e a chamada `this.calculosApi.listar().subscribe(...)` de `ngOnInit()`.
  - Adicionar `readonly carregarCalculos = (termo: string): Observable<SearchableSelectResult<CalculoDto>> => ...` mapeando cada `CalculoDto` para `{ value: c.id, label: this.rotuloCalculo(c), data: c }`.
  - Adicionar `readonly calculoSelecionadoOpcao = computed<SearchableSelectOption<CalculoDto> | null>(...)` a partir de `this.calculoSelecionado()`.
  - Adicionar `onCalculoSelecionado(opt: SearchableSelectOption<CalculoDto> | null): void` delegando para `this.onCalculoChange(opt?.value ?? '', true)`.
- Em `orcamento-form.page.html`: trocar `<select id="calc">` por `<app-searchable-select inputId="calc" formControlName="calculoMateriaisId" placeholder="Selecione" searchPlaceholder="Buscar cálculo por nome ou acabamento…" [loadOptions]="carregarCalculos" [selectedOption]="calculoSelecionadoOpcao()" (selectionChange)="onCalculoSelecionado($event)" />`.

- [ ] **Step 4: Rodar os testes de `orcamento-form.page.spec.ts`**

Run: `pnpm --filter @art-decor/web test -- --include='src/app/features/orcamentos/orcamento-form.page.spec.ts'`
Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add apps/web/src/app/features/calculadora/calculos.api.ts apps/web/src/app/features/orcamentos/orcamento-form.page.ts apps/web/src/app/features/orcamentos/orcamento-form.page.html apps/web/src/app/features/orcamentos/orcamento-form.page.spec.ts
git commit -m "feat(web): usar app-searchable-select no seletor de calculo do orcamento"
```

---

### Task 5: Frontend — Integração na Tela de Agenda (`agenda.page`)

**Files:**
- Modify: `apps/web/src/app/features/orcamentos/orcamentos.api.ts`
- Modify: `apps/web/src/app/features/agenda/agenda.page.ts`
- Modify: `apps/web/src/app/features/agenda/agenda.page.html`
- Create: `apps/web/src/app/features/agenda/agenda.page.spec.ts`

**Interfaces:**
- Consumes: `SearchableSelect`, `SearchableSelectOption`, `SearchableSelectResult`, `SeletorQuery`, `SeletorRespostaDto`, `aplicarParamsSeletor` (da Task 3).
- Produces:
  - `OrcamentosApi.aprovados(opts?: SeletorQuery): Observable<SeletorRespostaDto<OrcamentoDto>>`
  - `AgendaPage.carregarOrcamentosAprovados: (termo: string) => Observable<SearchableSelectResult<OrcamentoDto>>`

- [ ] **Step 1: Criar testes em `apps/web/src/app/features/agenda/agenda.page.spec.ts`**

Cobrir:
1. `ngOnInit` **não** chama `orcamentosApi.aprovados()` antecipadamente.
2. Ao abrir o modal "Novo serviço" e abrir o seletor de orçamento aprovado, chama `orcamentosApi.aprovados({ busca: '', limit: 20 })`; digitar `'#1005'` chama `orcamentosApi.aprovados({ busca: '#1005', limit: 20 })`.
3. Ao selecionar uma opção, `orcamentoEscolhido()` é preenchido diretamente com o `OrcamentoDto`, e o formulário recebe `descricaoServico`, `clienteTelefone` (formatado) e `clienteCpfCnpj` (formatado).

- [ ] **Step 2: Rodar `agenda.page.spec.ts` para confirmar falha**

Run: `pnpm --filter @art-decor/web test -- --include='src/app/features/agenda/agenda.page.spec.ts'`
Expected: FAIL (ainda chama `aprovados()` no `ngOnInit` e usa `<select id="ag-orc">`).

- [ ] **Step 3: Atualizar `OrcamentosApi`, `agenda.page.ts` e `agenda.page.html`**

- Em `orcamentos.api.ts`: alterar `aprovados(opts: SeletorQuery = {}): Observable<SeletorRespostaDto<OrcamentoDto>>` usando `aplicarParamsSeletor(new HttpParams(), opts)`.
- Em `agenda.page.ts`:
  - Importar `SearchableSelect`, `SearchableSelectOption`, `SearchableSelectResult`, `SELETOR_LIMITE_PADRAO`.
  - Remover `readonly aprovados = signal<OrcamentoDto[]>([])`, o método `carregarAprovados()` e todas as suas chamadas em `ngOnInit()`, `abrirNovo()`, `salvar()` e `confirmarExcluir()`.
  - Adicionar `readonly carregarOrcamentosAprovados = (termo: string): Observable<SearchableSelectResult<OrcamentoDto>> => ...` mapeando cada `OrcamentoDto` para `{ value: o.id, label: \`#${o.numero} — ${o.cliente.nome} (${this.money(o.valorTotal)})\`, sublabel: o.tipoServico, data: o }`.
  - Substituir `onOrcamentoChange(id: string)` por `onOrcamentoSelecionado(opt: SearchableSelectOption<OrcamentoDto> | null): void`, usando `opt?.data ?? null` para atualizar `orcamentoEscolhido` e aplicar o `patchValue` de `descricaoServico`, `clienteTelefone` e `clienteCpfCnpj`.
- Em `agenda.page.html`: substituir `<select id="ag-orc">` por `<app-searchable-select inputId="ag-orc" formControlName="orcamentoId" placeholder="Selecione um orçamento aprovado" searchPlaceholder="Buscar por número, cliente ou endereço…" [loadOptions]="carregarOrcamentosAprovados" (selectionChange)="onOrcamentoSelecionado($event)" />`.

- [ ] **Step 4: Rodar `agenda.page.spec.ts`**

Run: `pnpm --filter @art-decor/web test -- --include='src/app/features/agenda/agenda.page.spec.ts'`
Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add apps/web/src/app/features/orcamentos/orcamentos.api.ts apps/web/src/app/features/agenda/agenda.page.ts apps/web/src/app/features/agenda/agenda.page.html apps/web/src/app/features/agenda/agenda.page.spec.ts
git commit -m "feat(web): usar app-searchable-select no seletor de orcamento aprovado da agenda"
```

---

### Task 6: Frontend — Integração nos 4 Modais de Estoque (`estoque.page`) e Verificação Final

**Files:**
- Modify: `apps/web/src/app/features/produtos/produtos.api.ts`
- Modify: `apps/web/src/app/features/estoque/estoque.api.ts`
- Modify: `apps/web/src/app/features/estoque/estoque.page.ts`
- Modify: `apps/web/src/app/features/estoque/estoque.page.html`
- Modify: `apps/web/src/app/features/estoque/estoque.page.spec.ts`

**Interfaces:**
- Consumes: `SearchableSelect`, `SearchableSelectOption`, `SearchableSelectResult`, `SeletorQuery`, `SeletorRespostaDto`, `aplicarParamsSeletor` (da Task 3).
- Produces:
  - `ProdutosApi.listarAtivos(opts?: SeletorQuery): Observable<SeletorRespostaDto<ProdutoDto>>`
  - `EstoqueApi.listarOpcoesProdutos(opts?: SeletorQuery): Observable<SeletorRespostaDto<OpcaoProdutoEstoqueDto>>`
  - `EstoquePage.carregarProdutosAtivos` e `EstoquePage.carregarOpcoesProdutosSeletor`
  - `EstoquePage.produtoSelecionadoOpcao: Signal<SearchableSelectOption | null>`

- [ ] **Step 1: Atualizar e adicionar testes em `estoque.page.spec.ts`**

Atualizar mocks `produtosApiSpy.listarAtivos` e `estoqueApiSpy.listarOpcoesProdutos` para retornar `SeletorRespostaDto` (`{ itens: [...], total: ..., limit: 20 }`), ajustar os testes que antes esperavam chamada antecipada em `ngOnInit`/`ok()` e garantir testes cobrindo:
1. `ngOnInit` **não** chama `listarAtivos()` nem `listarOpcoesProdutos()` antecipadamente.
2. Abrir modal de Entrada e abrir `#ent-prod` chama `produtosApi.listarAtivos({ busca: '', limit: 20 })`; abrir Saída, Ajuste ou Histórico e abrir o seletor de produto chama `estoqueApi.listarOpcoesProdutos({ busca: '', limit: 20 })` preservando o sufixo `· Inativo` para produtos inativos.
3. Abrir Histórico a partir de uma linha da tabela (`abrir('historico', item)`) ou Ajuste a partir de uma movimentação (`ajustarDeHistorico(mov)`) exibe o nome e código do produto pré-selecionado no trigger fechado via `produtoSelecionadoOpcao()` mesmo sem o produto estar nos 20 primeiros resultados.
4. No Histórico (`#hi-prod`), limpar a seleção (`allowClear = true`, `clearLabel = 'Todos'`) volta `histFiltro.controls.produtoId` para `''`.
5. Selects de Lote (`#sai-lote` e `#aj-lote`) continuam funcionando inalterados quando um produto é selecionado no `app-searchable-select`.

- [ ] **Step 2: Rodar `estoque.page.spec.ts` para confirmar falha**

Run: `pnpm --filter @art-decor/web test -- --include='src/app/features/estoque/estoque.page.spec.ts'`
Expected: FAIL (ainda usa `<select>` nativos e carregamento antecipado).

- [ ] **Step 3: Atualizar `ProdutosApi`, `EstoqueApi`, `estoque.page.ts` e `estoque.page.html`**

- Em `produtos.api.ts`: alterar `listarAtivos(opts: SeletorQuery = {}): Observable<SeletorRespostaDto<ProdutoDto>>` usando `aplicarParamsSeletor(new HttpParams(), opts)`.
- Em `estoque.api.ts`: alterar `listarOpcoesProdutos(opts: SeletorQuery = {}): Observable<SeletorRespostaDto<OpcaoProdutoEstoqueDto>>` usando `aplicarParamsSeletor(new HttpParams(), opts)`.
- Em `estoque.page.ts`:
  - Importar `SearchableSelect`, `SearchableSelectOption`, `SearchableSelectResult`, `SELETOR_LIMITE_PADRAO`.
  - Remover `ativos`, `opcoesProdutos`, `carregarOpcoesProdutos()` e as chamadas antecipadas em `ngOnInit()`, `abrir()` e `ok()`.
  - Adicionar `readonly produtoSelecionadoOpcao = signal<SearchableSelectOption | null>(null)`.
  - Em `abrir(tipo, item)`: se `item` informado, definir `produtoSelecionadoOpcao.set({ value: item.produtoId, label: \`${item.nome} (${item.codigo})${item.situacao === 'Inativo' ? ' · Inativo' : ''}\` })`; senão `null`.
  - Em `ajustarDeHistorico(mov)`: definir `produtoSelecionadoOpcao.set({ value: mov.produtoId, label: \`${mov.produtoNome} (${mov.produtoCodigo})\` })`.
  - Em `limparHistorico()` e `fecharDialog()`: limpar `produtoSelecionadoOpcao.set(null)`.
  - Adicionar `readonly carregarProdutosAtivos = (termo: string) => ...` e `readonly carregarOpcoesProdutosSeletor = (termo: string) => ...` mapeando opções com rótulo `nome (codigo)` + sufixo ` · Inativo` quando aplicável.
- Em `estoque.page.html`:
  - Trocar `#ent-prod`, `#sai-prod`, `#aj-prod` e `#hi-prod` por `<app-searchable-select>` passando `inputId`, `formControlName="produtoId"`, `[loadOptions]`, `[selectedOption]="produtoSelecionadoOpcao()"`, `searchPlaceholder="Buscar por nome ou código…"` — e em `#hi-prod` adicionar `[allowClear]="true"`, `placeholder="Todos"`, `clearLabel="Todos"`.
  - Manter `#sai-lote` e `#aj-lote` inalterados.

- [ ] **Step 4: Rodar verificação completa do monorepo (API + Web: testes, lint e build)**

Run:
```powershell
pnpm --filter @art-decor/api test
if ($LASTEXITCODE -eq 0) { pnpm --filter @art-decor/api build }
if ($LASTEXITCODE -eq 0) { pnpm --filter @art-decor/web test }
if ($LASTEXITCODE -eq 0) { pnpm --filter @art-decor/web lint }
if ($LASTEXITCODE -eq 0) { pnpm --filter @art-decor/web build }
```
Expected: todas as suítes unitárias (API + Web), typecheck/lint e builds passam sem erros.

- [ ] **Step 5: Commit**

```powershell
git add apps/web/src/app/features/produtos/produtos.api.ts apps/web/src/app/features/estoque/estoque.api.ts apps/web/src/app/features/estoque/estoque.page.ts apps/web/src/app/features/estoque/estoque.page.html apps/web/src/app/features/estoque/estoque.page.spec.ts
git commit -m "feat(web): usar app-searchable-select nos modais de produto do estoque"
```
