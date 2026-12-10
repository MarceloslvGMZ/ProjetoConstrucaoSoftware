import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository, SelectQueryBuilder } from 'typeorm';
import { ItemEstoqueEntity } from '../entities/item-estoque.entity';
import { ItemEstoqueLoteEntity } from '../entities/item-estoque-lote.entity';
import { MovimentacaoEstoqueEntity } from '../entities/movimentacao-estoque.entity';
import { ProdutoEntity } from '../entities/produto.entity';
import {
  itemEstoqueLoteToEntity,
  itemEstoqueLoteToModel,
  itemEstoqueToEntity,
  itemEstoqueToModel,
  movimentacaoToEntity,
  movimentacaoToModel,
  num,
  produtoToModel,
} from '../mappers/domain.mappers';
import {
  BuscaSeletorQueryDto,
  SeletorResultado,
  normalizarBuscaSeletor,
} from '../models/common/busca-seletor-query.dto';
import { normalizarPaginacao } from '../models/common/paginacao-query.dto';
import {
  OpcaoProdutoEstoqueDto,
  SaldoEstoqueResponseDto,
} from '../models/estoque/estoque-response.dto';
import {
  ItemEstoque,
  ItemEstoqueLote,
  MovimentacaoEstoque,
  TipoAjusteEstoque,
  TipoMovimentacaoEstoque,
  arredondarQuantidade,
  criarErroSaldoInsuficienteLote,
  normalizarChaveLote,
  ordenarLotesEstoque,
} from '../models/estoque/estoque.model';
import { HistoricoMovimentacaoFiltroDto } from '../models/estoque/historico-movimentacao-filtro.dto';
import { Produto, SituacaoProduto } from '../models/produto/produto.model';

export interface ExecutarMovimentacaoAtomicaParams {
  id: string;
  produto: Produto;
  tipo: TipoMovimentacaoEstoque;
  motivo: string;
  tipoAjuste: TipoAjusteEstoque | null;
  quantidade: number;
  delta: number;
  lote: string | null;
  data: Date;
  usuarioResponsavelId: string;
  usuarioResponsavelNome: string;
  observacao: string | null;
  justificativa: string | null;
  movimentacaoOrigemId: string | null;
  criadoEm: Date;
}

export interface ConsultarEstoquePaginadoFiltros {
  termo?: string;
  apenasEstoqueBaixo: boolean;
  page: number;
  limit: number;
}

export interface ConsultarEstoquePaginadoResultado {
  itens: SaldoEstoqueResponseDto[];
  total: number;
  totalEstoqueBaixo: number;
}

const CONDICAO_ESTOQUE_BAIXO_SQL =
  '(COALESCE(e.quantidade_atual, 0) <= 0 OR (p.limite_minimo_estoque > 0 AND COALESCE(e.quantidade_atual, 0) <= p.limite_minimo_estoque))';

@Injectable()
export class EstoqueRepository {
  constructor(
    @InjectRepository(ItemEstoqueEntity)
    private readonly saldoRepo: Repository<ItemEstoqueEntity>,
    @InjectRepository(ItemEstoqueLoteEntity)
    private readonly loteRepo: Repository<ItemEstoqueLoteEntity>,
    @InjectRepository(MovimentacaoEstoqueEntity)
    private readonly movRepo: Repository<MovimentacaoEstoqueEntity>,
    @InjectRepository(ProdutoEntity)
    private readonly produtoRepo: Repository<ProdutoEntity>,
    private readonly dataSource: DataSource,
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

  async obterSaldoLote(produtoId: string, chaveLote: string): Promise<number> {
    const loteRow = await this.loteRepo.findOne({
      where: { produtoId, lote: chaveLote },
    });
    if (loteRow) {
      return num(loteRow.quantidadeAtual);
    }

    if (chaveLote === '') {
      const possuiLotes = await this.loteRepo.exist({ where: { produtoId } });
      if (!possuiLotes) {
        const saldoRow = await this.saldoRepo.findOne({ where: { produtoId } });
        return saldoRow ? num(saldoRow.quantidadeAtual) : 0;
      }
    }

    return 0;
  }

  async listarLotesPorProdutoIds(
    produtoIds: string[],
  ): Promise<Map<string, ItemEstoqueLote[]>> {
    const resultado = new Map<string, ItemEstoqueLote[]>();
    if (produtoIds.length === 0) {
      return resultado;
    }

    const rows = await this.loteRepo
      .createQueryBuilder('l')
      .where('l.produto_id IN (:...produtoIds)', { produtoIds })
      .andWhere('l.quantidade_atual > 0')
      .orderBy('l.lote', 'ASC')
      .getMany();

    for (const row of rows) {
      const model = itemEstoqueLoteToModel(row);
      const lista = resultado.get(model.produtoId) ?? [];
      lista.push(model);
      resultado.set(model.produtoId, lista);
    }

    for (const lista of resultado.values()) {
      lista.sort(ordenarLotesEstoque);
    }

    return resultado;
  }

  async executarMovimentacaoAtomica(
    params: ExecutarMovimentacaoAtomicaParams,
  ): Promise<MovimentacaoEstoque> {
    return this.dataSource.transaction(async (manager) => {
      await manager
        .createQueryBuilder()
        .insert()
        .into(ItemEstoqueEntity)
        .values({
          produtoId: params.produto.id,
          quantidadeAtual: '0',
          atualizadoEm: params.criadoEm,
        })
        .orIgnore()
        .execute();

      const saldoEntity = await manager.findOne(ItemEstoqueEntity, {
        where: { produtoId: params.produto.id },
        lock: { mode: 'pessimistic_write' },
      });
      const saldoAnterior = saldoEntity ? num(saldoEntity.quantidadeAtual) : 0;

      const qtdLotesExistentes = await manager.count(ItemEstoqueLoteEntity, {
        where: { produtoId: params.produto.id },
      });
      if (qtdLotesExistentes === 0 && saldoAnterior > 0) {
        await manager.save(
          ItemEstoqueLoteEntity,
          itemEstoqueLoteToEntity(
            new ItemEstoqueLote({
              produtoId: params.produto.id,
              lote: null,
              quantidadeAtual: saldoAnterior,
              atualizadoEm: saldoEntity?.atualizadoEm ?? params.criadoEm,
            }),
          ),
        );
      }

      const chaveLote = normalizarChaveLote(params.lote);
      const loteEntity = await manager.findOne(ItemEstoqueLoteEntity, {
        where: { produtoId: params.produto.id, lote: chaveLote },
        lock: { mode: 'pessimistic_write' },
      });
      const saldoLoteAnterior = loteEntity
        ? num(loteEntity.quantidadeAtual)
        : 0;
      const saldoLotePosterior = arredondarQuantidade(
        saldoLoteAnterior + params.delta,
      );

      if (saldoLotePosterior < 0) {
        throw new BadRequestException(
          criarErroSaldoInsuficienteLote({
            tipo: params.tipo,
            quantidade: params.quantidade,
            saldoDisponivel: saldoLoteAnterior,
            unidadeMedida: params.produto.unidadeMedida,
            lote: params.lote,
          }),
        );
      }

      const saldoPosterior = arredondarQuantidade(saldoAnterior + params.delta);

      await manager.save(
        ItemEstoqueLoteEntity,
        itemEstoqueLoteToEntity(
          new ItemEstoqueLote({
            produtoId: params.produto.id,
            lote: params.lote,
            quantidadeAtual: saldoLotePosterior,
            atualizadoEm: params.criadoEm,
          }),
        ),
      );

      await manager.save(
        ItemEstoqueEntity,
        itemEstoqueToEntity(
          new ItemEstoque({
            produtoId: params.produto.id,
            quantidadeAtual: saldoPosterior,
            atualizadoEm: params.criadoEm,
          }),
        ),
      );

      const totalMovs = await manager.count(MovimentacaoEstoqueEntity);
      const codigo = `MOV-${String(totalMovs + 1).padStart(3, '0')}`;

      const movimentacao = new MovimentacaoEstoque({
        id: params.id,
        codigo,
        produtoId: params.produto.id,
        produtoCodigo: params.produto.codigo,
        produtoNome: params.produto.nome,
        unidadeMedida: params.produto.unidadeMedida,
        tipo: params.tipo,
        motivo: params.motivo,
        tipoAjuste: params.tipoAjuste,
        quantidade: params.quantidade,
        saldoAnterior,
        saldoPosterior,
        lote: params.lote,
        saldoLoteAnterior,
        saldoLotePosterior,
        data: params.data,
        usuarioResponsavelId: params.usuarioResponsavelId,
        usuarioResponsavelNome: params.usuarioResponsavelNome,
        observacao: params.observacao,
        justificativa: params.justificativa,
        movimentacaoOrigemId: params.movimentacaoOrigemId,
        criadoEm: params.criadoEm,
      });

      const saved = await manager.save(
        MovimentacaoEstoqueEntity,
        movimentacaoToEntity(movimentacao),
      );
      return movimentacaoToModel(saved);
    });
  }

  async consultarEstoquePaginado(
    filtros: ConsultarEstoquePaginadoFiltros,
  ): Promise<ConsultarEstoquePaginadoResultado> {
    const { limit, skip } = normalizarPaginacao({
      page: filtros.page,
      limit: filtros.limit,
    });

    const qb = this.produtoRepo
      .createQueryBuilder('p')
      .leftJoin(ItemEstoqueEntity, 'e', 'e.produto_id = p.id');

    const termoLimpo = filtros.termo?.trim();
    if (termoLimpo) {
      qb.andWhere(
        '(LOWER(p.nome) LIKE LOWER(:termo) OR LOWER(p.codigo) LIKE LOWER(:termo))',
        { termo: `%${termoLimpo}%` },
      );
    }

    if (filtros.apenasEstoqueBaixo) {
      qb.andWhere(CONDICAO_ESTOQUE_BAIXO_SQL);
    }

    qb.orderBy('p.nome', 'ASC')
      .addOrderBy('p.id', 'ASC')
      .skip(skip)
      .take(limit);

    const [[produtoEntities, total], totalEstoqueBaixo] = await Promise.all([
      qb.getManyAndCount(),
      this.produtoRepo
        .createQueryBuilder('p')
        .leftJoin(ItemEstoqueEntity, 'e', 'e.produto_id = p.id')
        .where('p.situacao = :situacao', { situacao: SituacaoProduto.ATIVO })
        .andWhere(CONDICAO_ESTOQUE_BAIXO_SQL)
        .getCount(),
    ]);

    const produtoIds = produtoEntities.map((p) => p.id);
    const [saldos, lotesMap] =
      produtoIds.length > 0
        ? await Promise.all([
            this.saldoRepo.find({ where: { produtoId: In(produtoIds) } }),
            this.listarLotesPorProdutoIds(produtoIds),
          ])
        : [[], new Map<string, ItemEstoqueLote[]>()];

    const saldoMap = new Map<string, ItemEstoque>();
    for (const s of saldos) {
      saldoMap.set(s.produtoId, itemEstoqueToModel(s));
    }

    const itens = produtoEntities.map((entity) => {
      const produto = produtoToModel(entity);
      const estoque = saldoMap.get(produto.id);
      const lotes = lotesMap.get(produto.id) ?? [];
      return SaldoEstoqueResponseDto.fromModel(produto, estoque, lotes);
    });

    return {
      itens,
      total,
      totalEstoqueBaixo,
    };
  }

  async obterSaldosPorProdutoIds(
    produtoIds: string[],
  ): Promise<Map<string, number>> {
    const resultado = new Map<string, number>();
    if (produtoIds.length === 0) {
      return resultado;
    }

    const saldos = await this.saldoRepo.find({
      where: { produtoId: In(produtoIds) },
      select: ['produtoId', 'quantidadeAtual'],
    });

    for (const s of saldos) {
      resultado.set(s.produtoId, num(s.quantidadeAtual));
    }

    return resultado;
  }

  async listarOpcoesProdutos(
    filtros?: BuscaSeletorQueryDto,
  ): Promise<SeletorResultado<OpcaoProdutoEstoqueDto>> {
    const { busca, limit } = normalizarBuscaSeletor(filtros);
    const qb = this.produtoRepo
      .createQueryBuilder('p')
      .select(['p.id', 'p.codigo', 'p.nome', 'p.unidadeMedida', 'p.situacao']);

    if (busca) {
      qb.where('(p.nome ILIKE :busca OR p.codigo ILIKE :busca)', {
        busca: `%${busca}%`,
      });
    }

    const [produtos, total] = await qb
      .orderBy('p.nome', 'ASC')
      .addOrderBy('p.id', 'ASC')
      .take(limit)
      .getManyAndCount();

    const saldoMap = await this.obterSaldosPorProdutoIds(
      produtos.map((p) => p.id),
    );

    const itens = produtos.map((p) => {
      const dto = new OpcaoProdutoEstoqueDto();
      dto.produtoId = p.id;
      dto.codigo = p.codigo;
      dto.nome = p.nome;
      dto.unidadeMedida = p.unidadeMedida;
      dto.situacao = p.situacao as SituacaoProduto;
      dto.quantidadeAtual = saldoMap.get(p.id) ?? 0;
      return dto;
    });

    return {
      itens,
      total,
      limit,
    };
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
    await this.loteRepo.delete({ produtoId });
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

  private criarQueryMovimentacoes(
    filtros?: HistoricoMovimentacaoFiltroDto,
  ): SelectQueryBuilder<MovimentacaoEstoqueEntity> {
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

    const loteFiltro = filtros?.lote?.trim();
    if (loteFiltro) {
      qb.andWhere("LOWER(COALESCE(m.lote, '')) LIKE LOWER(:lote)", {
        lote: `%${loteFiltro}%`,
      });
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

    return qb;
  }

  async listarMovimentacoes(
    filtros?: HistoricoMovimentacaoFiltroDto,
  ): Promise<MovimentacaoEstoque[]> {
    const rows = await this.criarQueryMovimentacoes(filtros)
      .orderBy('m.data', 'DESC')
      .addOrderBy('m.criado_em', 'DESC')
      .addOrderBy('m.id', 'DESC')
      .getMany();
    return rows.map(movimentacaoToModel);
  }

  async listarMovimentacoesPaginado(
    filtros?: HistoricoMovimentacaoFiltroDto,
  ): Promise<{ itens: MovimentacaoEstoque[]; total: number }> {
    const { limit, skip } = normalizarPaginacao(filtros);
    const qb = this.criarQueryMovimentacoes(filtros);

    qb.orderBy('m.data', 'DESC')
      .addOrderBy('m.criado_em', 'DESC')
      .addOrderBy('m.id', 'DESC')
      .skip(skip)
      .take(limit);

    const [rows, total] = await qb.getManyAndCount();
    return {
      itens: rows.map(movimentacaoToModel),
      total,
    };
  }
}
