import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ItemEstoqueEntity } from '../entities/item-estoque.entity';
import { MovimentacaoEstoqueEntity } from '../entities/movimentacao-estoque.entity';
import {
  itemEstoqueToEntity,
  itemEstoqueToModel,
  movimentacaoToEntity,
  movimentacaoToModel,
} from '../mappers/domain.mappers';
import {
  ItemEstoque,
  MovimentacaoEstoque,
} from '../models/estoque/estoque.model';
import { HistoricoMovimentacaoFiltroDto } from '../models/estoque/historico-movimentacao-filtro.dto';

@Injectable()
export class EstoqueRepository {
  constructor(
    @InjectRepository(ItemEstoqueEntity)
    private readonly saldoRepo: Repository<ItemEstoqueEntity>,
    @InjectRepository(MovimentacaoEstoqueEntity)
    private readonly movRepo: Repository<MovimentacaoEstoqueEntity>,
  ) {}

  async proximoCodigoMovimentacao(): Promise<string> {
    const total = await this.movRepo.count();
    const numeroFormatado = String(total + 1).padStart(3, '0');
    return `MOV-${numeroFormatado}`;
  }

  async inicializarSaldo(
    produtoId: string,
    dataReferencia = new Date(),
  ): Promise<ItemEstoque> {
    const existente = await this.saldoRepo.findOne({ where: { produtoId } });
    if (existente) {
      return itemEstoqueToModel(existente);
    }
    const novo = new ItemEstoque({
      produtoId,
      quantidadeAtual: 0,
      atualizadoEm: dataReferencia,
    });
    const saved = await this.saldoRepo.save(itemEstoqueToEntity(novo));
    return itemEstoqueToModel(saved);
  }

  async obterSaldoPorProdutoId(
    produtoId: string,
  ): Promise<ItemEstoque | undefined> {
    const row = await this.saldoRepo.findOne({ where: { produtoId } });
    return row ? itemEstoqueToModel(row) : undefined;
  }

  async atualizarSaldo(
    produtoId: string,
    novaQuantidade: number,
    atualizadoEm = new Date(),
  ): Promise<ItemEstoque> {
    const item = new ItemEstoque({
      produtoId,
      quantidadeAtual: novaQuantidade,
      atualizadoEm,
    });
    const saved = await this.saldoRepo.save(itemEstoqueToEntity(item));
    return itemEstoqueToModel(saved);
  }

  async removerSaldoProduto(produtoId: string): Promise<void> {
    await this.saldoRepo.delete({ produtoId });
  }

  async registrarMovimentacao(
    movimentacao: MovimentacaoEstoque,
  ): Promise<MovimentacaoEstoque> {
    const saved = await this.movRepo.save(movimentacaoToEntity(movimentacao));
    return movimentacaoToModel(saved);
  }

  async findMovimentacaoById(
    id: string,
  ): Promise<MovimentacaoEstoque | undefined> {
    const row = await this.movRepo.findOne({ where: { id } });
    return row ? movimentacaoToModel(row) : undefined;
  }

  async possuiMovimentacoes(produtoId: string): Promise<boolean> {
    return this.movRepo.exist({ where: { produtoId } });
  }

  async listarMovimentacoes(
    filtros?: HistoricoMovimentacaoFiltroDto,
  ): Promise<MovimentacaoEstoque[]> {
    const qb = this.movRepo.createQueryBuilder('m');

    if (filtros?.produtoId) {
      qb.andWhere('m.produto_id = :produtoId', {
        produtoId: filtros.produtoId,
      });
    }

    if (filtros?.produto?.trim()) {
      const termo = `%${filtros.produto.trim()}%`;
      qb.andWhere(
        '(LOWER(m.produto_nome) LIKE LOWER(:termo) OR LOWER(m.produto_codigo) LIKE LOWER(:termo))',
        { termo },
      );
    }

    if (filtros?.tipo) {
      qb.andWhere('m.tipo = :tipo', { tipo: filtros.tipo });
    }

    if (filtros?.periodoInicial) {
      const dataInicial = new Date(filtros.periodoInicial);
      if (!isNaN(dataInicial.getTime())) {
        qb.andWhere('m.data >= :inicio', { inicio: dataInicial });
      }
    }

    if (filtros?.periodoFinal) {
      const dataFinal = new Date(filtros.periodoFinal);
      if (!isNaN(dataFinal.getTime())) {
        dataFinal.setHours(23, 59, 59, 999);
        qb.andWhere('m.data <= :fim', { fim: dataFinal });
      }
    }

    qb.orderBy('m.data', 'DESC').addOrderBy('m.criado_em', 'DESC');

    const rows = await qb.getMany();
    return rows.map(movimentacaoToModel);
  }
}
