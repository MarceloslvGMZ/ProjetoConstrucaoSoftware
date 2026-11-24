import { ApiProperty } from '@nestjs/swagger';

/**
 * Métricas consolidadas da visão geral (Fase 11).
 * Período padrão: mês civil atual no fuso do servidor (datas ISO em UTC).
 */
export class IndicadoresResponseDto {
  @ApiProperty({
    description: 'Início inclusivo do período considerado (ISO)',
    example: '2026-11-01T00:00:00.000Z',
  })
  periodoInicio!: string;

  @ApiProperty({
    description: 'Fim inclusivo do período considerado (ISO)',
    example: '2026-11-30T23:59:59.999Z',
  })
  periodoFim!: string;

  @ApiProperty({
    description:
      'Quantidade de orçamentos criados no mês (qualquer situação), pelo campo criadoEm',
    example: 12,
  })
  orcamentosNoMes!: number;

  @ApiProperty({
    description:
      'Soma de valorTotal dos orçamentos com situação Aprovado no mês (criadoEm), em BRL',
    example: 45800.5,
  })
  faturamentoPrevisto!: number;

  @ApiProperty({
    description: 'Total de produtos cadastrados (ativos e inativos)',
    example: 48,
  })
  produtosCadastrados!: number;

  @ApiProperty({
    description:
      'Produtos ativos com saldo abaixo do nível recomendado (mesma regra de GET /estoque)',
    example: 3,
  })
  produtosEstoqueBaixo!: number;

  @ApiProperty({
    description:
      'Agendamentos com dataInicio no mês e situação diferente de Cancelado',
    example: 7,
  })
  servicosAgendadosNoPeriodo!: number;

  @ApiProperty({
    description:
      'Até 5 orçamentos mais recentes do mês, ordenados por criadoEm desc',
    type: 'array',
    items: {
      type: 'object',
      properties: {
        id: { type: 'string' },
        numero: { type: 'number' },
        clienteNome: { type: 'string' },
        valorTotal: { type: 'number' },
        situacao: { type: 'string' },
        criadoEm: { type: 'string' },
      },
    },
  })
  orcamentosRecentes!: Array<{
    id: string;
    numero: number;
    clienteNome: string;
    valorTotal: number;
    situacao: string;
    criadoEm: string;
  }>;
}
