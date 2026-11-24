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
