import { Injectable } from '@nestjs/common';
import { IndicadoresResponseDto } from '../models/indicadores/indicadores-response.dto';
import { SituacaoAgendamento } from '../models/agenda/agendamento.model';
import { SituacaoOrcamento } from '../models/orcamento/orcamento.model';
import { AgendamentoRepository } from '../repositories/agendamento.repository';
import { OrcamentoRepository } from '../repositories/orcamento.repository';
import { EstoqueService } from './estoque.service';
import { ProdutoService } from './produto.service';

@Injectable()
export class IndicadoresService {
  constructor(
    private readonly orcamentoRepository: OrcamentoRepository,
    private readonly agendamentoRepository: AgendamentoRepository,
    private readonly produtoService: ProdutoService,
    private readonly estoqueService: EstoqueService,
  ) {}

  async obter(): Promise<IndicadoresResponseDto> {
    const agora = new Date();
    const inicio = new Date(agora.getFullYear(), agora.getMonth(), 1);
    const fim = new Date(
      agora.getFullYear(),
      agora.getMonth() + 1,
      0,
      23,
      59,
      59,
      999,
    );

    const inicioIso = inicio.toISOString().slice(0, 10);
    const fimIso = fim.toISOString().slice(0, 10);

    const [orcamentos, agendamentos, produtos, estoque] = await Promise.all([
      this.orcamentoRepository.search({
        periodoInicial: inicioIso,
        periodoFinal: fimIso,
      }),
      this.agendamentoRepository.search({
        dataInicio: inicioIso,
        dataFim: fimIso,
      }),
      this.produtoService.listar(),
      this.estoqueService.consultarEstoque(),
    ]);

    const aprovadosNoMes = orcamentos.filter(
      (o) => o.situacao === SituacaoOrcamento.APROVADO,
    );
    const faturamentoPrevisto = aprovadosNoMes.reduce(
      (acc, o) => acc + (o.valorTotal ?? 0),
      0,
    );

    const servicosAgendadosNoPeriodo = agendamentos.filter(
      (a) => a.situacao !== SituacaoAgendamento.CANCELADO,
    ).length;

    const orcamentosRecentes = [...orcamentos]
      .sort(
        (a, b) =>
          new Date(b.criadoEm).getTime() - new Date(a.criadoEm).getTime(),
      )
      .slice(0, 5)
      .map((o) => ({
        id: o.id,
        numero: o.numero,
        clienteNome: o.cliente.nome,
        valorTotal: o.valorTotal,
        situacao: o.situacao,
        criadoEm: new Date(o.criadoEm).toISOString(),
      }));

    const dto = new IndicadoresResponseDto();
    dto.periodoInicio = inicio.toISOString();
    dto.periodoFim = fim.toISOString();
    dto.orcamentosNoMes = orcamentos.length;
    dto.faturamentoPrevisto = Math.round(faturamentoPrevisto * 100) / 100;
    dto.produtosCadastrados = produtos.total;
    dto.produtosEstoqueBaixo = estoque.totalEstoqueBaixo;
    dto.servicosAgendadosNoPeriodo = servicosAgendadosNoPeriodo;
    dto.orcamentosRecentes = orcamentosRecentes;
    return dto;
  }
}
