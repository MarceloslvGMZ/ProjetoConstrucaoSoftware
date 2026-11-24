# Plano de implementação — frontend Art Decor e monorepo

Plano para transformar este repositório em um monorepo **pnpm + Turborepo** e implementar o frontend administrativo da **Art Decor — Forro PVC e Drywall** em Angular.

A prototipação (Figma, node `1:3`, *Screen prototypes*) é a referência de interface e de fluxo. A API NestJS já existente é a fonte de persistência, de autorização e de regras. A tela não conclui uma operação antes da confirmação do backend e não usa os números da demonstração como dados de produção.

## 1. Situação atual

O repositório é uma API NestJS na raiz, instalada com npm (`package-lock.json`). Não há aplicação frontend.

| Caso de uso | Prefixo HTTP | Situação |
|---|---|---|
| CU01 Usuários | `/usuarios` | Restrito a `Administrador` |
| CU02 Autenticação | `POST /auth/login` | JWT; sem rota de logout |
| CU03 Produtos | `/produtos` | Escrita para `Administrador` e `Vendas` |
| CU04 Estoque | `/estoque` | Saldo nasce com o produto; movimentação é a única alteração de saldo |
| CU05 Cálculo | `/calculos-materiais` | Cálculo manual, interpretação de texto e recálculo já persistem |
| CU06 Orçamentos | `/orcamentos` | Exige `calculoMateriaisId`; transições em rotas próprias |
| CU07 Agenda | `/agenda` | Orçamentos aprovados em `GET /orcamentos/aprovados-para-agendamento` |

Documentação interativa: `http://localhost:3000/api`.

O frontend consome esses contratos. Vocabulário exibido nas situações segue o que a API devolve:

| Tela | Valores da API |
|---|---|
| Usuário | Funções `Administrador`, `Vendas`, `Instalacao`. Situações `Ativo`, `Inativo` |
| Produto | `Ativo`, `Inativo` |
| Orçamento | `Rascunho`, `Emitido`, `Aprovado`, `Reprovado`, `Cancelado` |
| Agenda | `Agendado`, `Em Andamento`, `Concluido`, `Cancelado` |
| Estoque | `Em estoque`, `Estoque baixo`, `Sem estoque` |

Rótulos de interface podem ajustar acentuação (`Instalação`, `Concluído`) desde que o valor enviado e comparado seja o da API.

## 2. Fora deste plano

- Busca global e central de notificações. O cabeçalho não ganha controles sem comportamento definido.
- Recuperação de senha e canal de suporte, até existir fluxo e destino reais. O login não exibe ação que não executa nada.
- PDF, WhatsApp, impostos, descontos, pagamentos e faturamento realizado.
- Nova integração de inteligência artificial no browser. A calculadora chama `POST /calculos-materiais/ia/interpretar`. O texto da tela descreve interpretação de medidas. Se a API responder pelo interpretador heurístico, a interface não apresenta isso como modelo de IA.
- Dimensionamento de drywall, efeito de aprovação sobre o estoque, vários compromissos por orçamento, conflitos de horário e equipe responsável. Permanecem como estão na API até decisão de negócio.
- Pacote compartilhado de tipos entre API e web. Cada feature declara interfaces alinhadas ao Swagger. Um gerador OpenAPI só entra se a duplicação passar a atrasar o trabalho.

## 3. Decisões a confirmar antes de fechar as telas dependentes

Estas decisões não bloqueiam o monorepo, o design system nem o login. Bloqueiam apenas a tela que depende delas.

| Decisão | O que o plano adota até a confirmação |
|---|---|
| Métricas da visão geral | A página existe com carregamento, erro e vazio. Os números só aparecem depois de uma definição por métrica e de um endpoint consolidado. Listas completas não são somadas no browser para simular indicador. |
| Pré-visualização da calculadora | `POST /calculos-materiais/manual` grava o cálculo. A estimativa ao vivo, se for exigida a cada alteração de medida, precisa de um endpoint que calcule sem persistir. Sem esse endpoint, a tela só grava quando a pessoa pede para calcular ou gerar orçamento. As fórmulas permanecem no serviço de domínio da API. Acabamento e margem de perda seguem no mesmo payload, porque a API já os aplica. |
| Estoque mínimo por produto | A tela usa o status já calculado pela API (`Estoque baixo` e o filtro de alerta). Não se fixa o limite de dez unidades da demonstração. |
| Transições de orçamento e de agenda | A interface oferece as ações que a API já expõe (`emitir`, `aprovar`, `reprovar`, `cancelar`) e as situações que o `PATCH` aceita. Não se cria situação `Aguardando`, `Recusado`, `Pendente` ou `Confirmado`. |
| Exclusão física de produto com histórico | A ação de excluir chama `DELETE /produtos/:id` e exibe o erro do servidor. A inativação continua disponível na edição. |

## 4. Arquitetura alvo

```
/
├── package.json              # workspace privado, scripts via turbo
├── pnpm-workspace.yaml
├── turbo.json
├── pnpm-lock.yaml
├── .npmrc
├── .gitignore
├── README.md
├── docs/
└── apps/
    ├── api/                  # NestJS atual
    │   ├── src/
    │   ├── test/
    │   ├── package.json
    │   ├── nest-cli.json
    │   ├── tsconfig.json
    │   ├── tsconfig.build.json
    │   └── eslint.config.mjs
    └── web/                  # Angular novo
        ├── src/app/
        │   ├── core/         # sessão, HTTP, erros, guards
        │   ├── layout/       # shell, menu, cabeçalho
        │   ├── shared/ui/    # controles reutilizáveis
        │   └── features/     # uma pasta por área funcional
        ├── proxy.conf.json
        └── project.json ou angular.json
```

Não há pasta `packages/` nesta entrega.

### 4.1 Frontend

- Angular estável atual, componentes standalone, rotas lazy por funcionalidade.
- Template, estilo e classe em arquivos separados (`.html`, `.css`, `.ts`). Estilo do projeto: CSS, sem SCSS.
- Reactive Forms. Validação de formato no cliente; regra de negócio e unicidade confirmadas pela API.
- `HttpClient` com interceptor de `Authorization: Bearer` e interceptor que normaliza erro da API para mensagem acessível.
- Estado compartilhado em serviços de `core` (sessão) e serviços de feature. Sem store global adicional.
- Locale `pt-BR` para moeda, data e número. Valor monetário trafega como número; a formatação fica na apresentação.
- Formulário de inclusão e de edição do mesmo recurso usa o mesmo componente quando os campos são equivalentes (produto, orçamento, compromisso).

### 4.2 Rotas

| Rota | Conteúdo | Acesso |
|---|---|---|
| `/login` | Acesso administrativo | Visitante. Sessão ativa redireciona para `/visao-geral` |
| `/visao-geral` | Indicadores e atalhos | Autenticado |
| `/usuarios` | Listagem e diálogos | `Administrador` |
| `/produtos` | Listagem, detalhes e diálogos | Autenticado. Ações de escrita respeitam 403 |
| `/estoque` | Saldos, movimentação e histórico | Autenticado |
| `/calculadora` | Medidas e estimativa | `Administrador` e `Vendas` |
| `/orcamentos` | Listagem | Autenticado |
| `/orcamentos/novo` | Novo orçamento, com `calculoId` opcional na query | Autenticado |
| `/orcamentos/:id` | Edição | Autenticado |
| `/agenda` | Mês, dia e compromissos | Autenticado |

Usuário, produto, movimentação de estoque e compromisso abrem em diálogo, como na prototipação. Orçamento usa rota porque o formulário tem três seções e precisa sobreviver à navegação. Diálogos rolam por dentro e não estouram a altura da janela.

O menu lateral lista as sete áreas. Item sem permissão não aparece. Acesso direto à URL sem permissão vai para a visão geral com aviso.

## 5. Fases

Cada fase termina com o workspace instalável e com a fase anterior ainda funcionando. A API só muda quando a fase indicar.

### Fase 1 — Monorepo com pnpm e Turborepo

Objetivo: a API atual passa a viver em `apps/api`, sem mudar comportamento HTTP.

1. Exigir pnpm na raiz (`packageManager` no `package.json` da raiz). Baseline de Node: 22 LTS, mantendo a API compatível com Node 18+.
2. Criar `pnpm-workspace.yaml` com `apps/*`.
3. Criar `turbo.json` com as tasks `build`, `dev`, `lint`, `test` e `test:e2e`. `build` depende de `^build` e publica `dist/**`. `dev` fica persistente e fora do cache.
4. Mover para `apps/api`: `src/`, `test/`, `nest-cli.json`, `tsconfig.json`, `tsconfig.build.json`, `eslint.config.mjs`, `.prettierrc`, `.env.example` e o `package.json` atual.
5. Renomear o pacote da API para `@art-decor/api`, `private: true`. Scripts internos permanecem os do Nest (`start:dev`, `build`, `lint`, `test`, `test:e2e`). O script `dev` do pacote aponta para `start:dev`, para o Turbo ter um nome único.
6. Ajustar `rootDir`, `include` e caminhos do Jest e do ESLint para continuarem relativos a `apps/api`.
7. Na raiz, `package.json` privado com scripts que delegam ao Turbo: `dev`, `build`, `lint`, `test`, `test:e2e`.
8. Remover `package-lock.json`. Gerar `pnpm-lock.yaml` com `pnpm install`.
9. Atualizar `.gitignore` com `.turbo/`, `apps/*/dist/` e `apps/*/coverage/`.
10. Reescrever o README: instalação com `pnpm install`, API com `pnpm --filter @art-decor/api dev`, Swagger e seed do administrador. Corrigir a frase que ainda descreve persistência em memória; a API usa PostgreSQL via `DATABASE_URL`.

Critério: `pnpm install`, `pnpm --filter @art-decor/api test` e `pnpm --filter @art-decor/api dev` reproduzem o comportamento atual. Swagger continua em `http://localhost:3000/api`.

### Fase 2 — Aplicação Angular e contrato visual

Objetivo: app vazio, autenticável depois, já com a identidade da especificação.

1. Gerar `apps/web` com Angular CLI estável, standalone, roteamento, CSS e prefixo `app`. Nome do pacote: `@art-decor/web`.
2. Incluir o app no workspace. Scripts: `dev` (`ng serve`), `build`, `lint`, `test`. `pnpm dev` sobe API e web juntos.
3. Proxy de desenvolvimento de `/backend` para `http://localhost:3000`, para o browser chamar a API na mesma origem durante o `ng serve`. `environment` de produção recebe a URL absoluta da API.
4. Habilitar CORS na API para a origem do `ng serve`, configurável por variável (`WEB_ORIGIN`). Sem isso, um build estático servido em outra origem não conversa com a API.
5. Tokens semânticos em `styles.css`:

| Token | Valor |
|---|---|
| `--color-bg` | `#F7F7F6` |
| `--color-surface` | `#FFFFFF` |
| `--color-text` | `#171717` |
| `--color-text-muted` | `#747474` |
| `--color-border` | `#E8E8E6` |
| `--color-neutral` | `#F4F4F2` |
| `--color-positive` | `#62C9A6` |
| `--color-positive-soft` | `#E8F7F1` |
| `--color-attention` | `#E88EAE` |
| `--color-attention-soft` | `#FBEAF0` |
| `--radius-panel` | `13px` |
| `--radius-dialog` | `18px` |
| `--radius-control` | `10px` |
| `--sidebar-width` | `245px` |

6. Carregar **DM Sans** (texto e controles) e **Manrope** (títulos e números). Título de página: 30px no desktop e 25px abaixo do breakpoint de tablet.
7. Esqueleto de pastas `core`, `layout`, `shared/ui` e `features`, com as rotas da seção 4.2 apontando para páginas placeholder.

Critério: `pnpm dev` abre a web e a API. A página placeholder usa fundo, superfície e tipografia dos tokens, sem cor literal repetida nos componentes.

### Fase 3 — Núcleo de sessão e login

Objetivo: entrar, proteger rotas e sair.

1. `AuthApi` com `POST /auth/login`. Modelos: `accessToken`, `id`, `nome`, `email`, `funcao`, `situacao`. A senha existe só no formulário e no corpo da requisição.
2. `SessaoService` guarda o token e o perfil. "Lembrar acesso" usa `localStorage`; sem a opção, `sessionStorage`. Logout remove o armazenamento. Não há endpoint de logout; o token segue válido até expirar, e a interface trata o 401 limpando a sessão e voltando ao login.
3. Guard de autenticação nas rotas do shell. Guard de função nas rotas de usuários e da calculadora.
4. Tela de login: logotipo, "Acesso administrativo", "Bem-vindo de volta", e-mail, senha com exibir/ocultar, lembrar acesso e entrar. E-mail obrigatório e com formato válido. Senha obrigatória. Botão em carregamento e bloqueado contra duplo envio. Erro `E-mail ou Senha inválidos` (e a mensagem de bloqueio de 15 minutos após 5 tentativas) associado ao formulário, sem indicar qual campo falhou.
5. Interceptor anexa o bearer e, em erro de validação do Nest (`message` string ou array), devolve texto único para o formulário.

Critério: login com `admin@forros.com` abre o shell com o nome vindo da resposta. Recarregar a página mantém a sessão só quando "lembrar acesso" estava marcado. URL autenticada sem token cai em `/login`. Usuário que não é administrador não abre `/usuarios`.

### Fase 4 — Layout e componentes compartilhados

Objetivo: uma base visual usada por todas as features, sem antecipar tela de domínio.

Componentes, cada um com HTML, CSS e TypeScript separados:

| Componente | Responsabilidade |
|---|---|
| `AppShellComponent` | Menu + cabeçalho + `router-outlet` |
| `SidebarComponent` | Sete destinos, item ativo, gaveta com overlay abaixo do desktop |
| `HeaderComponent` | Breadcrumb, título da seção e avatar da sessão |
| `UserAvatarComponent` | Iniciais a partir do nome da sessão |
| `PageHeaderComponent` | Título, descrição e ação principal |
| `ButtonComponent` | Primário, secundário, destrutivo e só ícone, com nome acessível no caso do ícone |
| `FormFieldComponent` | Rótulo, controle projetado, ajuda e erro vinculado |
| `SearchFieldComponent` | Busca e limpar |
| `StatusBadgeComponent` | Texto da situação mais cor; a cor nunca é o único sinal |
| `StatCardComponent` | Rótulo, valor, período e variação quando a API enviar |
| `PanelComponent` | Superfície com cabeçalho opcional |
| `DialogComponent` | Foco inicial, contenção de Tab, Escape, restauração do foco e rolagem interna |
| `ConfirmDialogComponent` | Confirmação de exclusão e ações sensíveis |
| `EmptyStateComponent` | Sem registros e sem resultados de filtro, com textos distintos |
| `LoadingStateComponent` | Carregamento de consulta |
| `AlertComponent` | Aviso persistente, usado no estoque baixo |
| `PaginationComponent` | Paginação de apresentação sobre a lista já recebida. A API não pagina; o componente não finge paginação de servidor |

Breakpoint: menu fixo de 245px no desktop; gaveta no restante. Grades e formulários de duas colunas passam a uma coluna. Tabelas largas rolam na horizontal e, quando a leitura em tabela deixar de funcionar no celular, a mesma coleção ganha apresentação em cartões. Informação essencial continua visível.

Critério: shell navegável entre placeholders, teclado percorre menu e diálogo de exemplo, e foco visível usa os tokens.

### Fase 5 — Usuários

1. `UsuariosApi`: `GET /usuarios?filtro=`, `GET /usuarios/:id`, `POST /usuarios`, `PATCH /usuarios/:id`.
2. Listagem em cartões: iniciais, nome, função, situação e editar. Busca por nome ou função delegada ao query `filtro`, com contagem. Estado vazio e estado sem resultados separados.
3. Diálogo de criação: nome, e-mail, senha inicial e função, todos obrigatórios. E-mail com formato válido. A política de senha exibida é a que o servidor rejeita; o cliente não inventa um mínimo diferente do contrato atual. Sucesso fecha o diálogo e recarrega a lista. Falha mantém os campos.
4. Diálogo de edição: nome somente leitura, nova senha opcional (vazio mantém a atual), função e situação. O serviço não envia senha quando o campo está vazio.
5. Erros de e-mail único e de último administrador ativo aparecem no diálogo, vindos do servidor.

Critério: criar um usuário e vê-lo na lista após o 201. Editar função e inativar reflete na próxima consulta. Recarregar o browser mantém o dado.

### Fase 6 — Produtos

1. `ProdutosApi`: listagem com `busca`, `categoria` e `situacao`; `GET /produtos/:id`; `GET /produtos/ativos`; criar, atualizar e excluir.
2. Tabela: nome e código, categoria, preço unitário em `pt-BR`, estoque com a unidade do produto, situação e ações. Filtros com limpar. Confirmação antes de excluir.
3. Formulário único de produto: código, nome, categoria, unidade, valor unitário não negativo, coeficiente de consumo opcional e não negativo, descrição opcional, situação. Novo produto inicia `Ativo`. Na edição o código é somente leitura e não entra no corpo se a API o ignorar.
4. Categorias oferecidas: Forros, Perfis, Acessórios, Fixação. O valor gravado é o mesmo texto que a API de estoque e a calculadora já reconhecem; confirmar o literal exato no Swagger na hora de implementar (`Forro de PVC` aparece hoje como exemplo de filtro).
5. Detalhe somente leitura com os campos da especificação, saldo atual e passagem para a edição.

Critério: produto criado com saldo zero aparece em Produtos e, na fase seguinte, no Estoque. Editar preço não altera saldo. Exclusão bloqueada pelo servidor mantém o registro visível e mostra o motivo.

### Fase 7 — Estoque e histórico

1. `EstoqueApi`: `GET /estoque` (nome e filtro de alerta), `GET /estoque/:produtoId`, `GET /estoque/movimentacoes`, `POST /estoque/entradas`, `POST /estoque/saidas`, `POST /estoque/ajustes`.
2. Alerta de estoque baixo com ação que aplica o filtro já existente na API. Busca por nome.
3. Linha: produto, código, categoria, saldo, unidade e status. Ações: entrada, saída, ajuste e histórico.
4. Entrada: produto ativo, quantidade positiva, motivo `Reposicao` ou `Compra`, data e observação opcional.
5. Saída: produto, quantidade positiva, motivo `Uso` ou `Consumo`, data, observação e saldo disponível. Quantidade acima do saldo fica desabilitada no cliente e, se o servidor recusar, o diálogo permanece aberto com a mensagem.
6. Ajuste: produto, tipo `Acrescentar` ou `Reduzir`, quantidade positiva, justificativa obrigatória, data e observação. Redução acima do saldo segue a recusa do servidor.
7. Histórico: filtros de produto, tipo e período, com limpar. Colunas: data, identificador, produto, tipo, motivo, quantidade com sinal, saldo após e observação. "Ajustar" abre um ajuste novo com o produto preenchido. A movimentação antiga não é editada.

Critério: entrada soma, saída subtrai, ajuste nas duas direções deixa o saldo igual ao `saldoApos` da última movimentação. Duas consultas seguidas após gravar mostram o mesmo saldo.

### Fase 8 — Calculadora

1. `CalculosApi`: `GET /calculos-materiais/opcoes`, `GET /calculos-materiais`, `GET /calculos-materiais/:id`, `POST /calculos-materiais/manual`, `POST /calculos-materiais/ia/interpretar`, `PATCH /calculos-materiais/:id/recalcular`.
2. Dois modos na mesma página: medidas manuais (largura e comprimento positivas, em metros) e texto livre. Opções de acabamento e de margem vêm de `GET /opcoes`, não de uma lista fixa da demonstração.
3. Enquanto a pessoa digita, a tela valida formato e mostra área local só como largura × comprimento, identificada como conferência de medida. Materiais, quantidades e valores vêm da resposta da API. Mudar acabamento ou margem chama o recálculo do cálculo já gravado ou um novo cálculo, conforme o endpoint de pré-visualização decidido na seção 3.
4. Modo texto: envia o texto para `ia/interpretar` e lista cômodos, dimensões e áreas devolvidos. Resposta sem medidas mostra o formato aceito, usando a mensagem do servidor quando ela existir.
5. "Gerar orçamento" exige um cálculo persistido com medidas válidas e navega para `/orcamentos/novo?calculoId=`.

Critério: o exemplo de referência da especificação (4,5 m × 6 m) só é cobrado se a API, com o acabamento e a margem escolhidos, devolver esses números. A tela exibe o que a API calcular. Teste de componente garante que acabamento e margem entram no payload.

### Fase 9 — Orçamentos

1. `OrcamentosApi`: listar com número, cliente, período e situação; buscar por id; criar; atualizar; emitir, aprovar, reprovar e cancelar; excluir; listar aprovados para agendamento.
2. Faixa de indicadores da listagem (negociação, aprovado no mês, conversão) espera o endpoint da visão geral ou campos que a listagem já traga. Até a definição da seção 3, a faixa mostra carregamento ou o aviso de métrica pendente, nunca os valores da prototipação.
3. Filtros da especificação, com limpar. Cada linha: cliente, número, data, total (`mão de obra + material`, lido do total da API), situação, alterar e excluir com confirmação.
4. Formulário em três seções, reutilizado na inclusão e na edição:
   - Cliente: nome, telefone, endereço. CPF/CNPJ permanece opcional, porque a API já aceita e a prototipação não o torna obrigatório.
   - Serviço e valores: descrição, mão de obra, material e data.
   - Material: a coleção de itens devolvida pelo cálculo (descrição, quantidade, unidade). A pessoa revisa; o preço unitário do catálogo não é reaplicado em proposta antiga.
5. Inclusão exige um cálculo existente, escolhido na lista de `GET /calculos-materiais` ou recebido da calculadora. O número do orçamento é somente leitura após a criação.
6. Edição permite revisar os campos e disparar a transição de situação que a API expõe para o estado atual. Exclusão com dependência mostra o erro e mantém o registro.

Critério: gerar orçamento a partir de um cálculo persiste, aparece na listagem e continua associado a esse cálculo depois de recarregar. Aprovar torna o registro elegível para a agenda.

### Fase 10 — Agenda

1. `AgendaApi`: listar com `data`, `dataInicio`, `dataFim`, situação e cliente; buscar, criar, atualizar e excluir.
2. Cabeçalho com o mês visível e seleção do dia. A lista pede `dataInicio` e `dataFim` do mês (e o dia selecionado quando houver filtro de um dia). Cada compromisso mostra data e hora, serviço, cliente, endereço, número do orçamento e situação.
3. Novo compromisso: busca em `GET /orcamentos/aprovados-para-agendamento` por número ou cliente. Ao escolher, a tela mostra número, data, cliente, serviço, endereço e valor como leitura. Editáveis: data e hora, e situação inicial aceita pela API.
4. Edição altera data, hora e situação. O identificador do compromisso é o da agenda, distinto do orçamento. Exclusão pede confirmação.
5. Datas passadas, conflito e mais de um compromisso por orçamento seguem a validação já implementada no `AgendaService`. A mensagem do servidor permanece no formulário.

Critério: um orçamento aprovado pode ser agendado e o compromisso continua na data correta após navegar e recarregar. Orçamento não aprovado não entra no seletor.

### Fase 11 — Visão geral

Depende da definição das métricas (seção 3) e de um `GET` consolidado na API, por exemplo `/indicadores`, restrito a usuário autenticado. Cada métrica declara período e regra no contrato:

- Orçamentos no mês.
- Faturamento previsto.
- Produtos cadastrados.
- Produtos com estoque baixo.
- Serviços agendados no período.

A página compõe saudação com o nome da sessão, data atual no fuso configurado e os cartões. "Ver todos" abre orçamentos. "Calcular materiais", "Cadastrar produto" e "Agendar visita" abrem as rotas correspondentes. Orçamentos recentes vêm do mesmo contrato ou de `GET /orcamentos` com o período do mês, em quantidade limitada pela API quando ela passar a limitar; até lá, a página mostra os primeiros itens já ordenados pela resposta, com o recorte declarado na interface.

Estados: carregando, dados, sem dados e erro com tentar de novo.

Critério: alterar um orçamento ou um saldo e reabrir a visão geral muda o indicador correspondente. Nenhum número fica escrito no componente.

### Fase 12 — Acessibilidade, responsivo e testes de aceite

1. Rótulos ligados aos controles, erro com `aria-describedby`, foco visível, diálogos com o ciclo de foco da fase 4, tabelas com `th` e `caption` quando houver título.
2. Revisar as sete áreas em largura de desktop e em largura de celular: menu em gaveta, formulários em uma coluna, tabelas em rolagem ou cartão.
3. Testes de serviço e de componente, na ordem de prioridade da especificação:
   - login, guarda de rota e perfil no cabeçalho;
   - criação de usuário atualizando a lista;
   - produto criado, editado e inativado;
   - o mesmo produto na consulta de estoque;
   - entrada, saída e ajuste com saldo coerente, e saída acima do saldo recusada;
   - payload da calculadora com acabamento e margem, e navegação para o orçamento com o id retornado;
   - orçamento criado a partir do cálculo e, depois de aprovado, presente no seletor da agenda;
   - compromisso com id próprio;
   - falha de gravação mantendo o formulário preenchido.

Critério: `pnpm test` executa API e web. Os fluxos acima passam. A verificação manual percorre login → calcular → orçar → aprovar → agendar no browser.

## 6. Ajustes necessários na API, por fase

| Fase | Ajuste |
|---|---|
| 1 | Nenhum de comportamento. Só mudança de pasta, nome do pacote e scripts. `JWT_SECRET` documentado em `apps/api/.env.example`. Variáveis OpenRouter (`OPENROUTER_API_KEY`, `OPENROUTER_MODEL`, `OPENROUTER_BASE_URL`, `OPENROUTER_TIMEOUT_MS`) já existiam e permanecem opcionais — sem chave, o interpretador heurístico local continua ativo. |
| 2 | CORS por `WEB_ORIGIN` (habilitado em `main.ts`; padrão `http://localhost:4200`). |
| 8 | Endpoint de pré-visualização sem persistir, somente se a estimativa ao vivo for confirmada. |
| 11 | `GET` de indicadores com a regra de cada métrica documentada no Swagger. |

Nenhuma dessas mudanças altera o formato dos endpoints já usados pelos testes atuais, exceto a adição de rotas novas.

## 7. Critério de pronto do conjunto

- `pnpm install` na raiz instala API e web. `pnpm dev`, `pnpm build`, `pnpm lint` e `pnpm test` atravessam os dois pacotes pelo Turbo.
- As rotas da seção 4.2 abrem as telas descritas.
- Cores e raios vêm dos tokens. HTML, CSS e TypeScript ficam em arquivos separados.
- Cadastros sobrevivem à navegação e ao recarregamento porque vêm da API.
- Produtos e estoque leem o mesmo cadastro. O saldo muda por movimentação.
- O orçamento guarda o cálculo de origem. A agenda lista orçamentos aprovados atuais.
- Indicadores e a data da visão geral deixam de ser constantes.
- Todo botão visível executa uma ação definida.
- Erro de gravação não limpa o formulário nem fecha o diálogo.
- Fórmulas, estoque mínimo, transições novas e efeito da aprovação no estoque continuam nas regras já publicadas pela API até decisão explícita.
