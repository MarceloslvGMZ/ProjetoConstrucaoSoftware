import { FuncaoUsuario } from '../core/auth/auth.models';

export interface NavItem {
  label: string;
  path: string;
  title: string;
  description?: string;
  funcoes?: FuncaoUsuario[];
}

export const NAV_ITEMS: NavItem[] = [
  {
    label: 'Visão geral',
    path: '/visao-geral',
    title: 'Visão geral',
    description: 'Indicadores e atalhos operacionais',
  },
  {
    label: 'Usuários',
    path: '/usuarios',
    title: 'Usuários',
    description: 'Gestão de acessos e funções',
    funcoes: ['Administrador'],
  },
  {
    label: 'Produtos',
    path: '/produtos',
    title: 'Produtos',
    description: 'Catálogo de materiais',
  },
  {
    label: 'Estoque',
    path: '/estoque',
    title: 'Estoque',
    description: 'Saldos e movimentações',
  },
  {
    label: 'Calculadora',
    path: '/calculadora',
    title: 'Calculadora',
    description: 'Estimativa de materiais',
    funcoes: ['Administrador', 'Vendas'],
  },
  {
    label: 'Orçamentos',
    path: '/orcamentos',
    title: 'Orçamentos',
    description: 'Propostas comerciais',
  },
  {
    label: 'Agenda',
    path: '/agenda',
    title: 'Agenda',
    description: 'Serviços e visitas',
  },
];

export function tituloPorUrl(url: string): NavItem | undefined {
  const limpa = url.split('?')[0];
  if (limpa.startsWith('/orcamentos/')) {
    return {
      label: 'Orçamentos',
      path: '/orcamentos',
      title: limpa.includes('/novo') ? 'Novo orçamento' : 'Orçamento',
      description: 'Revisão e gravação da proposta',
    };
  }
  return NAV_ITEMS.find((item) => item.path === limpa);
}
