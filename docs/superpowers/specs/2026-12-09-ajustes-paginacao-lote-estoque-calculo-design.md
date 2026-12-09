# Design: Paginação no Backend, Controle de Lotes, Limite Mínimo de Estoque e Nomeação de Cálculos

**Data:** 2026-12-09  
**Projeto:** CostDeSoft / ForrOS (`apps/api` NestJS + TypeORM/PostgreSQL · `apps/web` Angular)  
**Status:** Aprovado

---

## 1. Intenção e o Porquê

Quatro ajustes integrados para melhorar escalabilidade, rastreabilidade de inventário e clareza operacional:

1. **Paginação no backend em todas as listagens:** hoje os 6 endpoints de listagem retornam todos os registros de uma vez, e o componente `app-pagination` já existente no frontend não está conectado. Paginar no banco evita trafegar listas inteiras e prepara o sistema para crescimento de dados.
2. **Controle de lotes no estoque:** na operação de forros e acabamentos, materiais iguais vindos de lotes diferentes (ex.: variação de lote/tonalidade) precisam ser diferenciados, sabendo de qual lote veio o produto e qual o saldo disponível em cada lote.
3. **Limite mínimo de estoque configurável por produto:** hoje o alerta de "Estoque baixo" compara o saldo atual contra uma constante fixa de `30` unidades (`ESTOQUE_NIVEL_RECOMENDADO_PADRAO`). Cada produto tem giro diferente e precisa definir seu próprio limite mínimo para gerar alertas confiáveis na tela de Estoque e na Visão Geral.
4. **Nomeação de cálculos na Calculadora de Materiais:** na tela de Orçamento, o seletor "Cálculo" mostra apenas acabamento, área e valor, tornando cálculos parecidos confusos de identificar. Permitir nomear cálculos na calculadora resolve a ambiguidade.

---

## 2. Objetivos, Não-Objetivos e Anti-Objetivos

### Objetivos
- Aplicar paginação real no banco de dados (`LIMIT`/`OFFSET` + contagem total) nas 6 listagens da aplicação (`Produtos`, `Estoque`, `Histórico de movimentações`, `Orçamentos`, `Agenda` e `Usuários`) e conectar todas ao componente `app-pagination` no frontend.
- Adicionar o campo `limiteMinimoEstoque` ao cadastro/edição/detalhe de `Produto` e utilizá-lo no cálculo de `statusEstoque`, `abaixoNivelRecomendado` e `totalEstoqueBaixo` (tela de Estoque e Visão Geral).
- Controlar múltiplos lotes por produto no Estoque, registrando `lote` nas movimentações (Entrada, Saída e Ajuste), mantendo saldo individual por lote e exibindo o detalhamento na tela de Estoque e no Histórico.
- Adicionar o campo `nome` ao cálculo de materiais nas duas abas da Calculadora (Manual e Assistente de IA) e destacá-lo no seletor "Cálculo" do formulário de Orçamento.

### Não-Objetivos
- Não vincular cálculos de materiais nem itens de orçamento a lotes específicos (a Calculadora continua trabalhando com produtos do catálogo).
- Não implementar data de validade de lote, baixa automática FIFO ou reserva de estoque na aprovação de orçamento.
- Não criar sistema manual de migrations TypeORM (o projeto opera com `TYPEORM_SYNC` aditivo).
- Não paginar o card resumo "Orçamentos recentes" (fixo em 5 itens) na Visão Geral nem os endpoints auxiliares de seleção (`GET /produtos/ativos`, `GET /orcamentos/aprovados-para-agendamento`, `GET /calculos-materiais`).

### Anti-Objetivos
- **Paginação apenas no frontend** (fatiar array completo em memória) — explicitamente rejeitada.
- **Alterações destrutivas de schema** incompatíveis com `TYPEORM_SYNC=true` em bancos com dados (ex.: alterar chave primária de `item_estoque` ou adicionar coluna `NOT NULL` sem valor padrão).
- **Perda de saldos existentes** anteriores à introdução de lotes.
- **Dropdowns incompletos em modais** (ex.: modais de Saída/Ajuste/Histórico no Estoque exibindo apenas os 10 produtos da página atual).

---

## 3. Restrições do Projeto

- **Stack:** Monorepo `pnpm` com `apps/api` (NestJS, TypeORM, PostgreSQL) e `apps/web` (Angular standalone com signals, Reactive Forms e CSS puro).
- **Validação HTTP estrita:** `apps/api/src/main.ts` usa `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })`. Todo query param ou campo novo (`page`, `limit`, `lote`, `limiteMinimoEstoque`, `nome`) precisa existir no respectivo DTO com decorators `class-validator`/`class-transformer`, caso contrário a API retorna HTTP 400.
- **Compatibilidade de schema:** `TYPEORM_SYNC` vem habilitado por padrão (`apps/api/src/config/database.config.ts`). Mudanças no banco devem ser estritamente aditivas (novas tabelas e novas colunas nullable ou com `default`).
- **Tipagem frontend:** não há pacote compartilhado; cada feature em `apps/web/src/app/features/*/*.api.ts` mantém suas interfaces alinhadas à API.
- **Testes unitários:** `apps/api/test/helpers/fake-repositories.ts` precisa espelhar os novos métodos/assinaturas dos repositórios para manter toda a suíte unitária verde.

---

## 4. Abordagens Consideradas

### Abordagem A — Tabela dedicada de saldo por lote (`item_estoque_lote`) + saldo total consolidado em `item_estoque` *(Escolhida)*
- Mantém `item_estoque` (1 linha por produto com o saldo total consolidado) e cria `item_estoque_lote` (`produto_id`, `lote`, `quantidade_atual`, `atualizado_em`), além da coluna `lote` em `movimentacao_estoque`.
- Toda movimentação atualiza `item_estoque_lote` e `item_estoque` na mesma transação.
- **Motivo da escolha:** permite paginação direta e simples no SQL em `GET /estoque` (incluindo filtro `estoqueBaixo` via `JOIN` entre `produto` e `item_estoque`), busca lotes apenas para os produtos da página atual, é 100% aditiva para `TYPEORM_SYNC=true` e preserva saldos legados sem lote.
- **Trade-off:** exige disciplina transacional no `EstoqueRepository`/`EstoqueService` para manter o saldo total sempre sincronizado com a soma dos lotes.

### Abordagem B — Substituir `item_estoque` por saldo exclusivo por lote (chave composta)
- Removeria o saldo consolidado e somaria `SUM(quantidade_atual) GROUP BY produto_id` em cada consulta.
- **Por que não foi escolhida:** alterar a PK da tabela `item_estoque` existente quebra `TYPEORM_SYNC=true` em bancos com dados e complica consultas paginadas com `GROUP BY / HAVING`.

### Abordagem C — Calcular saldo por lote dinamicamente a partir de `movimentacao_estoque`
- Adicionaria apenas a coluna `lote` no histórico e agregaria movimentações a cada consulta.
- **Por que não foi escolhida:** degrada conforme o histórico cresce, complica validação concorrente de saída por lote e não representa bem saldos legados.

---

## 5. Especificação Detalhada

### 5.1 Paginação no Backend e Frontend

#### Contrato de Paginação (API)
- Criar um DTO base compartilhado (ex.: `apps/api/src/models/common/paginacao-query.dto.ts`):
  - `page?: number` — `@IsOptional()`, `@Type(() => Number)`, `@IsInt()`, `@Min(1)`, padrão `1`.
  - `limit?: number` — `@IsOptional()`, `@Type(() => Number)`, `@IsInt()`, `@Min(1)`, `@Max(100)`, padrão `10` *(decisão de design proposta e aceita)*.
- Todos os DTOs de filtro das 6 listagens estendem ou incorporam esses dois campos:
  1. `GET /produtos` (`ProdutoFiltroDto`)
  2. `GET /estoque` (`EstoqueFiltroDto` — formalizando `nome`, `busca`, `estoqueBaixo`, `page`, `limit`)
  3. `GET /estoque/movimentacoes` (`HistoricoMovimentacaoFiltroDto`)
  4. `GET /orcamentos` (`OrcamentoFiltroDto`)
  5. `GET /agenda` (`AgendamentoFiltroDto`)
  6. `GET /usuarios` (`UsuarioFiltroDto` — formalizando `filtro`, `page`, `limit`)
- Formato de resposta preservando compatibilidade com as chaves atuais de cada endpoint e adicionando metadados de paginação:
  - `total`: total geral de registros que atendem aos filtros (independente da página)
  - `page`: página atual (>= 1)
  - `limit`: tamanho da página aplicada
  - `totalPages`: `total === 0 ? 0 : Math.ceil(total / limit)`
  - Coleção paginada na chave já existente (`produtos`, `itens`, `movimentacoes`, `orcamentos`, `agendamentos`, `usuarios`).
  - Em `GET /estoque`, `totalEstoqueBaixo` continua representando o total global de produtos **ativos** abaixo do nível recomendado (independente da página e do filtro de texto), alimentando tanto o alerta da tela de Estoque quanto o `IndicadoresService`.

#### Ordenação Determinística no SQL *(decisão técnica do autor)*
Para evitar repetição ou omissão de registros ao paginar:
- `produtos`: `nome ASC, id ASC`
- `estoque`: `p.nome ASC, p.id ASC`
- `estoque/movimentacoes`: `data DESC, criado_em DESC, id DESC`
- `orcamentos`: `numero DESC, id DESC`
- `agenda`: `data_inicio ASC, id ASC`
- `usuarios`: `nome ASC, id ASC`

#### Comportamento no Banco de Dados
- Todas as 6 consultas devem executar filtragem, ordenação, `COUNT` e `take(limit)`/`skip((page - 1) * limit)` no PostgreSQL via TypeORM `QueryBuilder` (`getManyAndCount()` ou query de contagem dedicada).
- **Atenção a `ProdutoService.listar`:** remover o `findAll()` prévio usado só para diferenciar `"Nenhum produto cadastrado"` de `"Nenhum produto encontrado"` e substituí-lo por `count()` leve apenas quando `total === 0`.
- **Atenção a `IndicadoresService`:** `produtoService.listar()` e `estoqueService.consultarEstoque()` continuam retornando `total` e `totalEstoqueBaixo` globais, mantendo os indicadores da Visão Geral exatos sem trazer todos os registros.

#### Comportamento no Frontend (Angular)
- Integrar o componente existente `app-pagination` (`apps/web/src/app/shared/ui/pagination/pagination.ts`) nas 6 listagens:
  1. `produtos.page` (abaixo da tabela/cards)
  2. `estoque.page` (abaixo da tabela/cards de saldos)
  3. `estoque.page` — modal de Histórico de movimentações (abaixo da tabela de movimentações)
  4. `orcamentos.page` (abaixo da lista de orçamentos)
  5. `agenda.page` (abaixo da lista de compromissos)
  6. `usuarios.page` (abaixo dos cards de usuários)
- Ao alterar ou limpar qualquer filtro, resetar `page` para `1` antes de recarregar.
- Ao excluir um item em uma página > 1 que fique vazia (ou onde `page > totalPages`), recuar para `Math.max(1, totalPages)` e recarregar.
- **Dropdowns nos modais de Estoque:** como a tabela de Estoque passa a exibir apenas a página atual (10 itens), os seletores de produto nos modais de **Saída**, **Ajuste** e **Histórico** não podem mais depender de `itens()`. Será exposto um endpoint leve `GET /estoque/produtos-opcoes` (retornando todos os produtos cadastrados com `{ produtoId, codigo, nome, unidadeMedida, situacao, quantidadeAtual }`) para popular esses `<select>`, enquanto o modal de **Entrada** continua usando `GET /produtos/ativos` (pois só produtos ativos aceitam entrada).

---

### 5.2 Limite Mínimo de Estoque e Alertas

#### Modelo de Dados
- `ProdutoEntity` (`tabela produto`): nova coluna:
  - `limite_minimo_estoque`: `decimal(12, 3)`, `default: 30` (não-nula).
- Domínio `Produto`: propriedade `limiteMinimoEstoque: number` (padrão `30` quando omitido na criação, mantendo compatibilidade com produtos legados e testes existentes).
- DTOs:
  - `CreateProdutoDto`: `limiteMinimoEstoque?: number` (`@IsOptional() @IsNumber() @Min(0)`).
  - `UpdateProdutoDto`: `limiteMinimoEstoque?: number` (`@IsOptional() @IsNumber() @Min(0)`).
  - `ProdutoResponseDto`: inclui `limiteMinimoEstoque: number`.
  - `SaldoEstoqueResponseDto`: inclui `limiteMinimoEstoque: number`.

#### Regra de Alerta (sobre o saldo total do produto)
`SaldoEstoqueResponseDto.calcularStatusEstoque(quantidadeAtual: number, limiteMinimoEstoque: number): StatusNivelEstoque`:
- Se `quantidadeAtual <= 0` → `StatusNivelEstoque.SEM_ESTOQUE` (`abaixoNivelRecomendado = true`)
- Senão, se `limiteMinimoEstoque > 0 && quantidadeAtual <= limiteMinimoEstoque` → `StatusNivelEstoque.ESTOQUE_BAIXO` (`abaixoNivelRecomendado = true`)
- Senão → `StatusNivelEstoque.EM_ESTOQUE` (`abaixoNivelRecomendado = false`)

Observações:
- O alerta avalia o **saldo total do produto** (soma de todos os lotes), conforme decisão do usuário.
- Se `limiteMinimoEstoque === 0`, o produto só entra em alerta quando estiver zerado (`Sem estoque`).
- O filtro `estoqueBaixo=true` em `GET /estoque` traduz essa mesma regra em SQL:
  `COALESCE(e.quantidade_atual, 0) <= 0 OR (p.limite_minimo_estoque > 0 AND COALESCE(e.quantidade_atual, 0) <= p.limite_minimo_estoque)`.
- `totalEstoqueBaixo` aplica essa mesma condição restrita a `p.situacao = 'Ativo'`.

#### Interface
- **Produtos (`produtos.page`):**
  - Formulário de criação/edição: adicionar campo numérico **"Limite mínimo de estoque"** (`min="0"`, `step="any"`, valor inicial `30` em novo cadastro).
  - Modal de detalhes: exibir `Limite mínimo de estoque` com a unidade de medida.
- **Estoque (`estoque.page`):**
  - Exibir o limite mínimo na linha/card do produto (ex.: coluna "Limite mínimo" ou junto ao estoque atual: `25 barra · mín. 30`).
  - Banner de alerta continua usando `totalEstoqueBaixo`; ao clicar em "Ver produtos" ativa o filtro `soBaixo` na página 1, e exibir botão/ação para limpar o filtro quando `soBaixo` ou `nome` estiver ativo.

---

### 5.3 Controle de Lotes no Estoque (Abordagem A)

#### Modelo de Dados
- Nova entidade `ItemEstoqueLoteEntity` (`tabela item_estoque_lote`), registrada em `entities/index.ts` e no módulo TypeORM:
  - `produtoId` (`produto_id`, `varchar(36)`, `@PrimaryColumn`)
  - `lote` (`lote`, `varchar(60)`, `@PrimaryColumn` — string vazia `''` representa saldo "Sem lote")
  - `quantidadeAtual` (`quantidade_atual`, `decimal(12, 3)`, `default: 0`)
  - `atualizadoEm` (`atualizado_em`, `timestamp`)
- `MovimentacaoEstoqueEntity` (`tabela movimentacao_estoque`):
  - Nova coluna `lote` (`varchar(60)`, `nullable: true`).
  - Novas colunas `saldo_lote_anterior` (`decimal(12, 3)`, `nullable: true`) e `saldo_lote_posterior` (`decimal(12, 3)`, `nullable: true`).
  - `saldo_anterior` e `saldo_posterior` continuam registrando o **saldo total consolidado do produto** (mantendo compatibilidade total com histórico anterior e testes), enquanto `saldo_lote_anterior` e `saldo_lote_posterior` registram o **saldo específico daquele lote** antes e depois da movimentação *(decisão confirmada pelo usuário)*.

#### Normalização e Compatibilidade com Saldos Legados
- **Normalização:** todo `lote` recebido na API passa por `trim()`. Se vazio ou omitido, é armazenado como `''` em `item_estoque_lote` e `null` em `movimentacao_estoque` e nos DTOs de resposta (exibido na UI como `"Sem lote"`).
- **Saldos pré-existentes (legados):** se um produto já tem `item_estoque.quantidade_atual > 0`, mas ainda não possui registros em `item_estoque_lote`:
  - Na leitura (`GET /estoque` e `GET /estoque/:produtoId`), o serviço sintetiza o lote legado `[{ lote: null, quantidadeAtual: saldoTotal, atualizadoEm }]` para que o usuário veja e consiga movimentar esse saldo imediatamente.
  - Na primeira movimentação desse produto, dentro da transação, se `item_estoque_lote` estiver vazio e `item_estoque.quantidade_atual > 0`, o repositório primeiro materializa a linha `(produtoId, '', quantidadeAtual)` em `item_estoque_lote` antes de aplicar a movimentação.

#### Regras de Movimentação por Lote
Todas as movimentações atualizam `item_estoque_lote`, `item_estoque` e inserem `movimentacao_estoque` **atomicamente em transação**:

1. **Entrada (`POST /estoque/entradas`):**
   - `RegistrarEntradaEstoqueDto` ganha `lote?: string` (`@IsOptional() @IsString() @MaxLength(60)`).
   - Soma `quantidade` ao saldo do lote informado (criando a linha se for lote novo) e ao saldo total do produto em `item_estoque`.
2. **Saída (`POST /estoque/saidas`):**
   - `RegistrarSaidaEstoqueDto` ganha `lote?: string` (`@IsOptional() @IsString() @MaxLength(60)`).
   - Verifica o saldo disponível **naquele lote específico** (`loteNormalizado`, sendo `''` quando omitido).
   - Se `quantidade > saldoDoLote`, rejeita com `BadRequestException` informando o saldo disponível daquele lote.
   - Subtrai `quantidade` do lote e do saldo total do produto.
3. **Ajuste (`POST /estoque/ajustes`):**
   - `RegistrarAjusteEstoqueDto` ganha `lote?: string` (`@IsOptional() @IsString() @MaxLength(60)`).
   - Se `movimentacaoOrigemId` for informado e `lote` não for enviado, herda o `lote` da movimentação de origem.
   - `Acrescentar`: soma ao lote (criando se novo) e ao saldo total.
   - `Reduzir`: valida `quantidade <= saldoDoLote` e subtrai do lote e do saldo total.
4. **Exclusão de produto (`ProdutoService.excluir`):**
   - Ao remover saldo do produto (`removerSaldoProduto`), remove também eventuais registros em `item_estoque_lote`.

#### Respostas da API
- `SaldoEstoqueResponseDto` inclui:
  - `lotes: { lote: string | null; quantidadeAtual: number; atualizadoEm: Date }[]` — apenas lotes com `quantidadeAtual > 0`, ordenados por `lote` (lotes nomeados em ordem alfabética, `"Sem lote"` por último).
- `MovimentacaoEstoqueResponseDto` inclui:
  - `lote: string | null`
  - `saldoLoteAnterior: number | null`
  - `saldoLotePosterior: number | null`
  - (`saldoAnterior` e `saldoPosterior` continuam sendo o saldo consolidado total do produto).
- `HistoricoMovimentacaoFiltroDto` aceita filtro opcional `lote?: string` (`@IsOptional() @IsString() @MaxLength(60)`), filtrando por correspondência parcial case-insensitive (`ILIKE`).

#### Interface (`estoque.page`)
- **Listagem de Estoque (tabela e cards):** exibe o saldo total do produto, o limite mínimo e o detalhamento de cada lote com saldo > 0 (ex.: chips/lista `Lote A: 20 barra · Lote B: 15 barra`, ou `Sem lote: 10 barra`).
- **Modal Registrar Entrada:** campo texto **"Lote (opcional)"** com `<datalist>` populado com os lotes existentes do produto selecionado (via `GET /estoque/:produtoId`), permitindo escolher um lote já existente ou digitar um lote novo.
- **Modal Registrar Saída:** ao selecionar o produto, carrega `GET /estoque/:produtoId` e exibe o campo **"Lote"** (`<select>` listando os lotes com saldo > 0, ex.: `LOTE-01 — 25 barra`, `Sem lote — 10 barra`). Se houver apenas 1 lote com saldo, seleciona-o automaticamente. O texto **"Saldo disponível"** e o limite `max` do input de quantidade passam a refletir o saldo do **lote selecionado**.
- **Modal Registrar Ajuste:** ao selecionar o produto, carrega os lotes via `GET /estoque/:produtoId`.
  - Para **Reduzir**: seleciona entre os lotes com saldo > 0 (mostrando o saldo do lote selecionado).
  - Para **Acrescentar**: campo de lote com `<datalist>` dos lotes existentes (permitindo acrescentar em lote existente ou criar novo).
- **Modal Histórico de movimentações:** adiciona campo de filtro opcional por **Lote**, coluna **Lote** na tabela (mostrando o código do lote ou `"Sem lote"`) e na coluna **Saldo após** exibe tanto o saldo do lote quanto o total do produto quando `saldoLotePosterior !== null` (ex.: `5 (total: 25)`), mantendo apenas `saldoPosterior` para movimentações antigas pré-lote.

---

### 5.4 Nomeação de Cálculos na Calculadora e Exibição no Orçamento

#### Modelo de Dados e API
- `CalculoMateriaisEntity` (`tabela calculo_materiais`): nova coluna `nome` (`varchar(120)`, `nullable: true`).
- Domínio `CalculoMateriais`: propriedade `nome: string | null`.
- DTOs:
  - `CalcularManualDto`: adiciona `nome?: string` (`@IsOptional() @IsString() @MaxLength(120)`).
  - `InterpretarIaDto`: adiciona `nome?: string` (`@IsOptional() @IsString() @MaxLength(120)`).
  - `RecalcularDto`: adiciona `nome?: string` (`@IsOptional() @IsString() @MaxLength(120)`). Quando enviado (inclusive string vazia), atualiza o nome do cálculo (`trim() || null`); quando `undefined`, preserva o nome atual.
  - `CalculoMateriaisResponseDto`: adiciona `nome: string | null`.
- `CalculoMateriaisService`: normaliza `nome?.trim() || null` ao criar ou recalcular.

#### Interface
- **Calculadora (`calculadora.page`):**
  - Adicionar campo **"Nome do cálculo (opcional)"** (placeholder `"Ex.: Casa João - Sala e Cozinha"`, `maxlength="120"`) no topo das duas abas (`Cálculo Manual` e `Assistente de IA`).
  - Enviar `nome` em `manual()`, `interpretar()` e `recalcular()`.
  - No painel lateral ("Lista de materiais"), exibir o nome do cálculo quando informado.
- **Orçamento (`orcamento-form.page`):**
  - No `<select id="calc">` ("Cálculo"):
    - Com nome: `{{ c.nome }} · {{ c.tipoAcabamento }} · {{ c.areaTotalM2 }} m² · {{ money(c.valorEstimadoTotal) }}`
    - Sem nome (cálculos antigos ou não nomeados): `{{ c.tipoAcabamento }} · {{ c.areaTotalM2 }} m² · {{ money(c.valorEstimadoTotal) }} · {{ fmtDate(c.dataCalculo) }}`
  - No resumo exibido logo abaixo do `<select>`, manter `descricaoAmbientes` e `valorMateriais`.

---

## 6. O Que Fica a Critério do Implementador

- Estilização CSS detalhada dos chips/badges de lotes na tabela e cards de Estoque, e posicionamento visual do `app-pagination`, seguindo os tokens existentes em `apps/web/src/styles.css`.
- Detalhes internos de composição de queries e transações TypeORM (`DataSource.transaction` / `EntityManager`) no `EstoqueRepository`.
- Organização e cobertura detalhada dos testes unitários no backend (`apps/api/test/unit/`) e frontend (`apps/web/`).
