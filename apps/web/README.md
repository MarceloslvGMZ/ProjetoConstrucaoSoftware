# @art-decor/web

Frontend Angular 20 do administrativo **Art Decor / ForrOS**. Painel com login, visão geral, usuários, produtos, estoque, calculadora de materiais, orçamentos e agenda.

A visão completa do sistema (backend, papéis, rotas da API e deploy) está no [README da raiz](../../README.md).

```bash
# na raiz do monorepo
pnpm --filter @art-decor/web dev
```

Abre http://localhost:4200. Em desenvolvimento, `/backend/*` é encaminhado à API em `http://localhost:3000` (`proxy.conf.json`). Em produção, `environment.ts` aponta para `https://api-artdecor.up.railway.app`.

| Rota | Acesso |
|---|---|
| `/login` | Visitante |
| `/visao-geral`, `/produtos`, `/estoque`, `/orcamentos`, `/agenda` | Usuário autenticado |
| `/usuarios` | Administrador |
| `/calculadora` | Administrador e Vendas |
