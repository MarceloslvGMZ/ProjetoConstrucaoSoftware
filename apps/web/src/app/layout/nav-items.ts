import { FuncaoUsuario } from '../core/auth/auth.models';

export interface NavItem {
  label: string;
  path: string;
  title: string;
  description?: string;
  eyebrow?: string;
  icon: string;
  funcoes?: FuncaoUsuario[];
  badgeKey?: 'estoqueBaixo';
}

export const NAV_ITEMS: NavItem[] = [
  {
    label: 'Visão geral',
    path: '/visao-geral',
    title: 'Visão geral',
    description: 'Acompanhe o desempenho da sua operação hoje.',
    icon: 'overview',
  },
  {
    label: 'Usuários',
    path: '/usuarios',
    title: 'Usuários',
    eyebrow: 'Administração',
    description: 'Gerencie acessos e permissões da equipe.',
    icon: 'users',
    funcoes: ['Administrador'],
  },
  {
    label: 'Produtos',
    path: '/produtos',
    title: 'Produtos',
    eyebrow: 'Catálogo',
    description: 'Gerencie o catálogo de materiais da empresa.',
    icon: 'box',
  },
  {
    label: 'Estoque',
    path: '/estoque',
    title: 'Estoque',
    eyebrow: 'Controle de inventário',
    description: 'Acompanhe as quantidades e registre movimentações com precisão.',
    icon: 'stock',
    badgeKey: 'estoqueBaixo',
  },
  {
    label: 'Calculadora',
    path: '/calculadora',
    title: 'Calculadora',
    description: 'Informe as medidas e receba a lista completa em segundos.',
    icon: 'calc',
    funcoes: ['Administrador', 'Vendas'],
  },
  {
    label: 'Orçamentos',
    path: '/orcamentos',
    title: 'Orçamentos',
    description: 'Consulte e acompanhe as propostas comerciais.',
    icon: 'quote',
  },
  {
    label: 'Agenda',
    path: '/agenda',
    title: 'Agenda',
    description: 'Organize medições, instalações e compromissos.',
    icon: 'calendar',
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
      icon: 'quote',
    };
  }
  return NAV_ITEMS.find((item) => item.path === limpa);
}
