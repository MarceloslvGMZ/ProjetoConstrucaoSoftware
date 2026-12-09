# Design: Select Pesquisável com Limite de Linhas e Busca no Backend

**Data:** 2026-12-09  
**Projeto:** CostDeSoft / ForrOS (`apps/api` NestJS + TypeORM/PostgreSQL · `apps/web` Angular)  
**Status:** Aprovado

---

## 1. Intenção e o Porquê

Hoje os campos `<select>` alimentados por registros dinâmicos do banco carregam todas as linhas de uma vez em um elemento `<select>` nativo do navegador, sem pesquisa e sem limite. Na prática, isso gera dois problemas:

1. **Dificuldade para localizar registros:** conforme o número de cálculos, orçamentos aprovados e produtos cresce, o usuário precisa rolar listas longas sem conseguir filtrar por texto.
2. **Registros parecem "sumir" ou ficam difíceis de alcançar:** o menu do `<select>` nativo fica limitado à altura da tela e dois endpoints (`GET /orcamentos/aprovados-para-agendamento` e `GET /produtos/ativos`) executam `findAll()` sem cláusula `ORDER BY`, fazendo registros aparecerem em ordem imprevisível. Além disso, três dos quatro endpoints (`calculos-materiais`, `aprovados-para-agendamento` e `produtos/ativos`) executam consultas N+1 no backend para toda a tabela a cada abertura de tela ou modal.

O objetivo é substituir esses selects dinâmicos por um componente reutilizável de **select pesquisável com limite de linhas** (`app-searchable-select`), apoiado por **busca, ordenação determinística e limite reais no banco de dados**.

---

## 2. Objetivos, Não-Objetivos e Anti-Objetivos

### Objetivos
- Criar um componente reutilizável `app-searchable-select` em `apps/web/src/app/shared/ui/searchable-select/` integrado a Angular Reactive Forms (`ControlValueAccessor`) e `<app-form-field>`.
- Aplicar o componente nos **6 selects ligados a entidades que crescem**:
  1. **Orçamento** (`orcamento-form.page`): campo **Cálculo** (`#calc`).
  2. **Agenda** (`agenda.page`, modal Novo serviço): campo **Orçamento aprovado** (`#ag-orc`).
  3. **Estoque** (`estoque.page`, modal Entrada): campo **Produto** (`#ent-prod`).
  4. **Estoque** (`estoque.page`, modal Saída): campo **Produto** (`#sai-prod`).
  5. **Estoque** (`estoque.page`, modal Ajuste): campo **Produto** (`#aj-prod`).
  6. **Estoque** (`estoque.page`, modal Histórico): campo **Produto** (`#hi-prod`), mantendo a opção de limpar para "Todos".
- Exibir um número limitado de linhas por vez (padrão: **20**) com caixa de pesquisa interna e rodapé indicando quantos resultados existem no total (ex.: *"Mostrando 20 de 145 — digite para filtrar"*). Quando houver mais registros que o limite, o usuário encontra os demais digitando na busca.
- Adicionar suporte a `?busca=` e `?limit=` nos 4 endpoints correspondentes do backend (`GET /calculos-materiais`, `GET /orcamentos/aprovados-para-agendamento`, `GET /produtos/ativos` e `GET /estoque/produtos-opcoes`), com ordenação determinística no SQL e eliminação das consultas N+1.
- Garantir que o valor já selecionado (em edição de orçamento, retorno da calculadora ou atalho de Ajuste/Histórico no Estoque) continue exibindo seu rótulo corretamente mesmo quando não estiver entre os primeiros `N` registros retornados pela busca padrão.

### Não-Objetivos
- Não trocar os 17 `<select>` de listas fixas curtas (situação, categoria, margem de perda, motivo, função, papel no cálculo, tipo de ajuste/movimentação).
- Não trocar os `<select>` de **Lote** nos modais de Saída e Ajuste de Estoque (são filtrados por um único produto e continuam como `<select>` simples). *(Decisão proposta pelo assistente e mantida sem objeções.)*
- Não implementar paginação interna / botão "Carregar mais" ou scroll infinito dentro do dropdown — a localização dos registros além do limite inicial é feita pela caixa de busca.
- Não adicionar bibliotecas externas de UI (como Angular Material, PrimeNG ou `ng-select`) — manter o padrão do projeto em Angular standalone + CSS puro.
- Não alterar o schema do banco de dados.

### Anti-Objetivos
- **Filtrar e fatiar apenas no frontend** mantendo o backend trazendo todas as linhas da tabela com N+1 — explicitamente descartado.
- **Dropdown cortado dentro de `<app-dialog>`** por causa do `overflow: auto` do corpo do modal.
- **Campo selecionado ficar em branco ou exibir UUID** quando o registro já salvo não estiver nos primeiros `N` itens da listagem inicial.
- **Quebrar validação HTTP do NestJS** por query params não declarados em DTO (o backend usa `forbidNonWhitelisted: true`).

---

## 3. Restrições do Projeto

- **Stack:** Monorepo `pnpm` com `apps/api` (NestJS, TypeORM, PostgreSQL) e `apps/web` (Angular 20 standalone, signals, Reactive Forms, CSS puro, sem biblioteca externa de UI).
- **Validação estrita na API:** `apps/api/src/main.ts` usa `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })`. Todo query param novo (`busca`, `limit`) deve estar em DTO com decorators `class-validator` / `class-transformer`.
- **Modais com scroll interno:** `apps/web/src/app/shared/ui/dialog/dialog.css` usa `.dialog__body { overflow: auto; }` e `.dialog-root { z-index: 40; }`. O painel suspenso do select precisa escapar desse recorte.
- **Tipagem sem pacote compartilhado:** `apps/web/src/app/features/*/*.api.ts` mantém suas próprias interfaces sincronizadas com a API.
- **Repositórios fake nos testes unitários:** `apps/api/test/helpers/fake-repositories.ts` precisa espelhar os novos métodos dos repositórios para manter toda a suíte unitária da API verde.

---

## 4. Abordagens Consideradas

### Abordagem A — Componente `app-searchable-select` + busca e limite reais no backend *(Escolhida)*
- Cria o componente reutilizável `app-searchable-select` em `apps/web/src/app/shared/ui/` conectado à busca assíncrona com debounce nos 4 endpoints do backend.
- Atualiza os 4 endpoints da API para aceitar `?busca=` e `?limit=`, aplicar filtro/ordenação/`LIMIT` no PostgreSQL, eliminar N+1 e retornar `{ itens, total, limit }`.
- **Trade-off:** toca frontend e 4 endpoints do backend (incluindo preservar o rótulo do item selecionado fora dos `N` primeiros), mas resolve de forma definitiva usabilidade, ordenação e escalabilidade.
- **Motivo da escolha:** o usuário escolheu a Abordagem A porque Cálculos e Orçamentos crescem continuamente, e a API já tinha consultas N+1 nesses endpoints que voltariam a degradar com o crescimento da base.

### Abordagem B — Mesmo `app-searchable-select`, mas filtro e limite apenas no frontend
- Carregaria a lista completa de cada endpoint uma vez e faria filtro + `slice(0, limit)` em memória, ajustando apenas `ORDER BY` no backend.
- **Trade-off:** mais simples e rápido de entregar, com busca instantânea sem rede, mas mantém tráfego e consultas N+1 sem limite no servidor à medida que a base cresce.
- **Por que não foi escolhida:** não resolve o problema estrutural de retornar todas as linhas de uma vez do servidor.

---

## 5. Especificação Detalhada

### 5.1 Contrato do Backend (`apps/api`)

#### DTO e Helpers Compartilhados *(decisão técnica do autor)*
Criar `apps/api/src/models/common/busca-seletor-query.dto.ts`:
- Constantes:
  - `SELETOR_LIMITE_PADRAO = 20`
  - `SELETOR_LIMITE_MAXIMO = 100`
- Classe `BuscaSeletorQueryDto`:
  - `busca?: string` — `@IsOptional()`, `@IsString()`, `@MaxLength(120)`
  - `limit?: number` — `@IsOptional()`, `@Type(() => Number)`, `@IsInt()`, `@Min(1)`, `@Max(100)`
- Helper `normalizarBuscaSeletor(dto?: BuscaSeletorQueryDto)`:
  - Retorna `{ busca?: string; limit: number }`, aplicando `trim()` em `busca` (undefined se vazio) e clamp de `limit` entre `1` e `100` (padrão `20`).

#### Envelope de Resposta Padronizado *(decisão técnica do autor)*
Os 4 endpoints de seleção passam a retornar um objeto JSON uniforme (evitando dependência de headers customizados em CORS e alinhado ao padrão `{ total, ... }` já usado nas listagens paginadas):

```ts
{
  itens: T[],     // até `limit` registros que atendem à busca
  total: number,  // total geral de registros que atendem à busca (sem o limit)
  limit: number,  // limite efetivamente aplicado
}
```

#### Regras por Endpoint

1. **`GET /calculos-materiais`** (`CalculoMateriaisController.listar(@Query() filtros: BuscaSeletorQueryDto)`)
   - **Filtro `busca` (`ILIKE %busca%`):** `c.nome`, `c.tipo_acabamento`, `c.descricao_ambientes`, `c.tipo_servico`.
   - **Ordenação determinística:** `c.data_calculo DESC, c.id DESC` (mais recentes primeiro).
   - **Otimização:** consulta paginada no banco com `take(limit)` e `getManyAndCount()`; hidratar `comodos` e `itens` em lote (`In(ids)`) apenas para os `≤ limit` cálculos retornados (em vez de 2 queries por linha da tabela toda).

2. **`GET /orcamentos/aprovados-para-agendamento`** (`OrcamentoController.listarAprovadosParaAgendamento(@Query() filtros: BuscaSeletorQueryDto)`)
   - **Filtro fixo no SQL:** `o.situacao = 'Aprovado' AND o.possui_agendamento = false`.
   - **Filtro `busca` (`ILIKE %busca%`):** `o.cliente_nome`, `CAST(o.numero AS TEXT)` (também normalizando prefixos opcionais `#` ou `#ORC-` para localizar por número), `o.tipo_servico`, `o.cliente_endereco_obra`.
   - **Ordenação determinística:** `o.numero DESC, o.id DESC`.
   - **Otimização:** `getManyAndCount()` no SQL com `take(limit)`; hidratar `itens` e `historico` em lote (`In(ids)`) apenas para os `≤ limit` orçamentos retornados.

3. **`GET /produtos/ativos`** (`ProdutoController.listarAtivos(@Query() filtros: BuscaSeletorQueryDto)`)
   - **Filtro fixo no SQL:** `p.situacao = 'Ativo'`.
   - **Filtro `busca` (`ILIKE %busca%`):** `p.nome`, `p.codigo`.
   - **Ordenação determinística:** `p.nome ASC, p.id ASC`.
   - **Otimização:** `getManyAndCount()` no SQL com `take(limit)`; buscar saldos e `historico` em lote (`In(ids)`) apenas para os `≤ limit` produtos retornados, eliminando o N+1 e preservando integralmente o contrato de `ProdutoResponseDto` *(decisão técnica do autor)*.

4. **`GET /estoque/produtos-opcoes`** (`EstoqueController.listarOpcoesProdutos(@Query() filtros: BuscaSeletorQueryDto)`)
   - **Filtro fixo:** mantém todos os produtos (ativos e inativos), preservando a regra atual dos modais de Saída, Ajuste e Histórico.
   - **Filtro `busca` (`ILIKE %busca%`):** `p.nome`, `p.codigo`.
   - **Ordenação determinística:** `p.nome ASC, p.id ASC`.
   - **Otimização:** `getManyAndCount()` no SQL com `take(limit)` e consulta de saldos filtrada por `produto_id IN (:...ids)` apenas para os `≤ limit` produtos retornados.

---

### 5.2 Componente Reutilizável no Frontend (`app-searchable-select`)

Localização: `apps/web/src/app/shared/ui/searchable-select/`

#### Modelo de Dados e API do Componente *(decisão técnica do autor)*
- Tipo de opção:
  ```ts
  export interface SearchableSelectOption<T = unknown> {
    value: string;
    label: string;
    sublabel?: string; // informação secundária opcional (ex.: código, área/valor, status "Inativo")
    data?: T;          // payload original para evitar nova busca quando o consumidor precisa do objeto
  }

  export interface SearchableSelectResult<T = unknown> {
    items: SearchableSelectOption<T>[];
    total: number;
  }
  ```
- Integração com formulários: implementa `ControlValueAccessor` (suporta `formControlName`, `disabled`, `touched`/`dirty` e foco acessível via `inputId`).
- Inputs principais:
  - `inputId`: `string` (para ligar com `<app-form-field forId="...">`).
  - `placeholder`: `string` (ex.: `'Selecione'`, `'Todos'`).
  - `searchPlaceholder`: `string` (ex.: `'Buscar por nome ou código…'`).
  - `allowClear`: `boolean` (padrão `false`; `true` no Histórico de Estoque para voltar a `"Todos"`).
  - `clearLabel`: `string` (padrão `'Limpar'`, ex.: `'Todos'` no Histórico).
  - `selectedOption`: `SearchableSelectOption<T> | null` — permite ao pai informar o rótulo do valor já selecionado quando o formulário é pré-preenchido (edição/atalho) e o item não está entre os `20` primeiros da lista inicial.
  - `loadOptions`: `(termo: string) => Observable<SearchableSelectResult<T>>` — função de consulta fornecida pela página (permite manter as chamadas nas APIs de cada feature com tipagem forte).
  - `debounceMs`: `number` (padrão `250`).
  - `emptyText` / `noResultsText`: textos customizáveis para lista vazia sem busca e com busca.
- Outputs:
  - `selectionChange`: `SearchableSelectOption<T> | null` — emite o item selecionado (com `data`) ou `null` ao limpar, facilitando ações reativas na tela (como preencher dados do orçamento na Agenda ou carregar cálculo em Orçamento).

#### Comportamento e UX
1. **Estado fechado:** visualmente alinhado aos controles padronizados de `styles.css` (mesma altura `2.85rem`, borda, fundo `#f5f5f5`, seta à direita e estado inválido herdado de `.field--invalid`). Exibe o `label` do item selecionado ou o `placeholder`.
2. **Abertura e carga sob demanda:**
   - Ao abrir o dropdown, dispara `loadOptions('')` (usando `switchMap` para cancelar requisições antigas) e foca automaticamente o campo de busca interno.
   - Enquanto o usuário digita, aplica debounce (`250ms`) e chama `loadOptions(termo)`.
   - Se a busca falhar, exibe mensagem de erro dentro do painel com botão **"Tentar novamente"** sem travar o formulário.
3. **Limite e rodapé informativo:**
   - A lista tem altura máxima controlada (`max-height`, ex.: `16rem`) com rolagem suave para até 20 itens.
   - Quando `total > items.length`, exibe um rodapé discreto: *"Mostrando {{ items.length }} de {{ total }} — digite para filtrar"*.
   - Quando `allowClear` está ativo e existe valor selecionado (ou no topo da lista do Histórico), permite voltar facilmente para `''` (`Todos`).
4. **Posicionamento seguro dentro de `<app-dialog>`:**
   - O painel de opções é posicionado com `position: fixed` calculado via `getBoundingClientRect()` do trigger, com `z-index: 60` (acima do `.dialog-root` que usa `z-index: 40`).
   - Se não houver espaço suficiente abaixo do campo na viewport, abre automaticamente **para cima**.
   - Fecha ao clicar fora, ao pressionar `Escape` ou ao redimensionar/rolar o container ancestral (sem fechar quando o usuário rola a própria lista interna do dropdown).
5. **Teclado e Acessibilidade:**
   - `ArrowDown` / `ArrowUp` movem o destaque ativo entre opções; `Enter` seleciona; `Escape` fecha e devolve o foco ao botão trigger.
   - Atributos ARIA adequados (`role="combobox"`, `aria-expanded`, `aria-controls`, `role="listbox"`, `role="option"`, `aria-selected`, `aria-activedescendant`).

---

### 5.3 Integração nas 3 Telas

1. **Orçamento (`apps/web/src/app/features/orcamentos/orcamento-form.page`)**
   - Substituir `<select id="calc">` por `<app-searchable-select inputId="calc" formControlName="calculoMateriaisId" ...>`.
   - Remover o carregamento antecipado de todos os cálculos em `ngOnInit()` (`this.calculosApi.listar()`).
   - `loadOptions(termo)` chama `calculosApi.listar({ busca: termo, limit: 20 })` mapeando cada cálculo com `rotuloCalculo(c)`.
   - `selectedOption` deriva do signal `calculoSelecionado()` (que já é carregado via `calculosApi.buscar(id)` em edição ou retorno da calculadora), garantindo que qualquer cálculo antigo apareça com o rótulo completo no campo fechado.
   - Ao selecionar um cálculo no componente, continuar chamando `onCalculoChange(id, true)` para carregar os detalhes/itens e atualizar `valorMaoDeObra`.

2. **Agenda (`apps/web/src/app/features/agenda/agenda.page`)**
   - No modal de Novo serviço, substituir `<select id="ag-orc">` por `<app-searchable-select inputId="ag-orc" formControlName="orcamentoId" ...>`.
   - Remover o carregamento antecipado de todos os aprovados em `ngOnInit()` e ao salvar/excluir; a consulta acontece quando o usuário abre o select no modal de novo serviço.
   - `loadOptions(termo)` chama `orcamentosApi.aprovados({ busca: termo, limit: 20 })`, exibindo `#{{ o.numero }} — {{ o.cliente.nome }}` e sublabel com valor/serviço.
   - Ao selecionar (`selectionChange`), atualizar `orcamentoEscolhido` diretamente com `option.data` e preencher `descricaoServico`, `clienteTelefone` e `clienteCpfCnpj` exatamente como hoje.

3. **Estoque (`apps/web/src/app/features/estoque/estoque.page`)**
   - Substituir os 4 `<select>` de produto por `<app-searchable-select>`:
     - **Entrada (`#ent-prod`):** `loadOptions` chama `produtosApi.listarAtivos({ busca: termo, limit: 20 })`.
     - **Saída (`#sai-prod`), Ajuste (`#aj-prod`) e Histórico (`#hi-prod`):** `loadOptions` chama `estoqueApi.listarOpcoesProdutos({ busca: termo, limit: 20 })`, mantendo o sufixo `· Inativo` quando aplicável.
     - **Histórico (`#hi-prod`):** configurar `allowClear = true` e `placeholder = 'Todos'` / `clearLabel = 'Todos'`.
   - Remover o carregamento antecipado completo de `produtosApi.listarAtivos()` e `api.listarOpcoesProdutos()` em `ngOnInit()` (e recargas redundantes após salvar).
   - Quando um modal é aberto já com produto pré-selecionado (`abrir('historico', item)` ou `ajustarDeHistorico(mov)`), passar `selectedOption` montado a partir do `item` / `mov` para exibir o nome e código imediatamente no campo fechado.
   - Manter inalterados os selects de Lote (`#sai-lote`, `#aj-lote`) e toda a lógica existente de `valueChanges` para carregar os lotes do produto escolhido.

---

## 6. O Que Fica a Cargo do Construtor

- Detalhes visuais finos do `app-searchable-select` (espaçamentos internos, ícones SVG de lupa/seta/limpar, cores de hover/foco ativo), respeitando as variáveis CSS já definidas em `apps/web/src/styles.css`.
- Estratégia exata de sincronização de `selectedOption` interno vs externo no `app-searchable-select` (ex.: cachear a última opção escolhida localmente ao clicar + aceitar `selectedOption` do pai para pré-preenchimento).
- Organização exata dos testes unitários no backend (`calculo-materiais`, `orcamento`, `produto`, `estoque` e `fake-repositories.ts`) e no frontend (`searchable-select.spec.ts`, `orcamento-form.page.spec.ts`, `estoque.page.spec.ts`, e teste de integração da agenda se aplicável).
- Decisão de exibir ou não `sublabel` separado vs rótulo em linha única, desde que todas as informações atuais de identificação (nome/código do produto, número/cliente/valor do orçamento, nome/acabamento/área/valor do cálculo) continuem visíveis para diferenciar itens parecidos.
