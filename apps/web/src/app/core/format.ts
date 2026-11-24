const currency = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

const dateFmt = new Intl.DateTimeFormat('pt-BR');
const dateTimeFmt = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'short',
});

export function formatCurrency(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return '—';
  }
  return currency.format(value);
}

export function formatDate(value: string | Date | null | undefined): string {
  if (!value) {
    return '—';
  }
  const d = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) {
    return '—';
  }
  return dateFmt.format(d);
}

export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) {
    return '—';
  }
  const d = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) {
    return '—';
  }
  return dateTimeFmt.format(d);
}

export function formatQuantidadeUnidade(
  quantidade: number | null | undefined,
  unidade: string | null | undefined,
): string {
  const qtd = Number(quantidade);
  if (!Number.isFinite(qtd)) {
    return '—';
  }

  const qtdFmt = new Intl.NumberFormat('pt-BR', {
    maximumFractionDigits: 3,
  }).format(qtd);

  const base = (unidade ?? '').trim();
  if (!base) {
    return qtdFmt;
  }

  const plural = qtd === 1 ? base : pluralizarUnidade(base);
  return `${qtdFmt} ${plural}`;
}

function pluralizarUnidade(unidade: string): string {
  const limpa = unidade.replace(/\.$/, '');
  const mapa: Record<string, string> = {
    un: 'uns',
    und: 'unds',
    unidade: 'unidades',
    pc: 'pcs',
    pç: 'pçs',
    peca: 'peças',
    peça: 'peças',
    barra: 'barras',
    metro: 'metros',
    m: 'm',
    kg: 'kg',
    kit: 'kits',
    pacote: 'pacotes',
    caixa: 'caixas',
    rolo: 'rolos',
    par: 'pares',
    litr: 'litros',
    litro: 'litros',
  };

  const chave = limpa.toLowerCase();
  if (mapa[chave]) {
    const plural = mapa[chave];
    return unidade.endsWith('.') && !plural.endsWith('.')
      ? `${plural}.`
      : plural;
  }

  if (/[aeiouáéíóú]$/i.test(limpa)) {
    return `${limpa}s`;
  }
  if (/[lr]$/i.test(limpa)) {
    return `${limpa}es`;
  }
  if (/m$/i.test(limpa) && limpa.length > 1) {
    return `${limpa}s`;
  }
  return `${limpa}s`;
}

export function statusTone(
  situacao: string,
): 'neutral' | 'positive' | 'attention' | 'muted' {
  const s = situacao.toLowerCase();
  if (
    s.includes('ativo') ||
    s.includes('aprovado') ||
    s.includes('conclu') ||
    s.includes('em estoque')
  ) {
    return 'positive';
  }
  if (
    s.includes('inat') ||
    s.includes('cancel') ||
    s.includes('reprov') ||
    s.includes('sem estoque') ||
    s.includes('baixo')
  ) {
    return 'attention';
  }
  if (s.includes('rascunho') || s.includes('emitido') || s.includes('agend')) {
    return 'muted';
  }
  return 'neutral';
}
