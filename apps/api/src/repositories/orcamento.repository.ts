import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository, SelectQueryBuilder } from 'typeorm';
import { ItemOrcamentoEntity } from '../entities/item-orcamento.entity';
import { OrcamentoEntity } from '../entities/orcamento.entity';
import { OrcamentoHistoricoEntity } from '../entities/orcamento-historico.entity';
import {
  itemOrcamentoToEntity,
  orcamentoHistoricoToEntity,
  orcamentoToEntity,
  orcamentoToModel,
} from '../mappers/domain.mappers';
import {
  BuscaSeletorQueryDto,
  normalizarBuscaSeletor,
} from '../models/common/busca-seletor-query.dto';
import { normalizarPaginacao } from '../models/common/paginacao-query.dto';
import { OrcamentoFiltroDto } from '../models/orcamento/orcamento-filtro.dto';
import {
  Orcamento,
  SituacaoOrcamento,
} from '../models/orcamento/orcamento.model';

@Injectable()
export class OrcamentoRepository {
  constructor(
    @InjectRepository(OrcamentoEntity)
    private readonly repo: Repository<OrcamentoEntity>,
    @InjectRepository(ItemOrcamentoEntity)
    private readonly itemRepo: Repository<ItemOrcamentoEntity>,
    @InjectRepository(OrcamentoHistoricoEntity)
    private readonly historicoRepo: Repository<OrcamentoHistoricoEntity>,
  ) {}

  private async hydrateMany(rows: OrcamentoEntity[]): Promise<Orcamento[]> {
    if (rows.length === 0) {
      return [];
    }

    const ids = rows.map((r) => r.id);
    const [itens, historico] = await Promise.all([
      this.itemRepo.find({ where: { orcamentoId: In(ids) } }),
      this.historicoRepo.find({
        where: { orcamentoId: In(ids) },
        order: { dataHora: 'ASC' },
      }),
    ]);

    const itensPorOrcamento = new Map<string, ItemOrcamentoEntity[]>();
    for (const item of itens) {
      const lista = itensPorOrcamento.get(item.orcamentoId) ?? [];
      lista.push(item);
      itensPorOrcamento.set(item.orcamentoId, lista);
    }

    const historicoPorOrcamento = new Map<string, OrcamentoHistoricoEntity[]>();
    for (const log of historico) {
      const lista = historicoPorOrcamento.get(log.orcamentoId) ?? [];
      lista.push(log);
      historicoPorOrcamento.set(log.orcamentoId, lista);
    }

    return rows.map((row) =>
      orcamentoToModel(
        row,
        itensPorOrcamento.get(row.id) ?? [],
        historicoPorOrcamento.get(row.id) ?? [],
      ),
    );
  }

  private async persistChildren(orcamento: Orcamento): Promise<void> {
    await this.itemRepo.delete({ orcamentoId: orcamento.id });
    if (orcamento.itens.length) {
      await this.itemRepo.save(
        orcamento.itens.map((i) => itemOrcamentoToEntity(i, orcamento.id)),
      );
    }

    const existentes = await this.historicoRepo.count({
      where: { orcamentoId: orcamento.id },
    });
    if ((orcamento.historico?.length ?? 0) > existentes) {
      const novos = orcamento.historico.slice(existentes);
      await this.historicoRepo.save(
        novos.map((h) => orcamentoHistoricoToEntity(h, orcamento.id)),
      );
    }
  }

  async proximoNumero(): Promise<number> {
    const raw = await this.repo
      .createQueryBuilder('o')
      .select('MAX(o.numero)', 'max')
      .getRawOne<{ max: string | number | null }>();
    const max =
      raw?.max === null || raw?.max === undefined ? 1000 : Number(raw.max);
    return max + 1;
  }

  async create(orcamento: Orcamento): Promise<Orcamento> {
    const saved = await this.repo.save(orcamentoToEntity(orcamento));
    await this.persistChildren(orcamento);
    const [hydrated] = await this.hydrateMany([saved]);
    return hydrated;
  }

  async findAll(): Promise<Orcamento[]> {
    const rows = await this.repo.find();
    return this.hydrateMany(rows);
  }

  async findById(id: string): Promise<Orcamento | undefined> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row) {
      return undefined;
    }
    const [hydrated] = await this.hydrateMany([row]);
    return hydrated;
  }

  async findByNumero(numero: number): Promise<Orcamento | undefined> {
    const row = await this.repo.findOne({ where: { numero } });
    if (!row) {
      return undefined;
    }
    const [hydrated] = await this.hydrateMany([row]);
    return hydrated;
  }

  private criarQueryBusca(
    filtros?: OrcamentoFiltroDto,
  ): SelectQueryBuilder<OrcamentoEntity> {
    const qb = this.repo.createQueryBuilder('o');

    if (!filtros) {
      return qb;
    }

    if (filtros.numero !== undefined) {
      qb.andWhere('o.numero = :numero', { numero: filtros.numero });
    }

    if (filtros.cliente?.trim()) {
      qb.andWhere('LOWER(o.cliente_nome) LIKE LOWER(:cliente)', {
        cliente: `%${filtros.cliente.trim()}%`,
      });
    }

    if (filtros.situacao) {
      qb.andWhere('o.situacao = :situacao', { situacao: filtros.situacao });
    }

    if (filtros.periodoInicial) {
      const dataInicial = this.parseInicioDia(filtros.periodoInicial);
      if (dataInicial) {
        qb.andWhere('COALESCE(o.data_emissao, o.criado_em) >= :inicio', {
          inicio: dataInicial,
        });
      }
    }

    if (filtros.periodoFinal) {
      const dataFinal = this.parseFimDia(filtros.periodoFinal);
      if (dataFinal) {
        qb.andWhere('COALESCE(o.data_emissao, o.criado_em) <= :fim', {
          fim: dataFinal,
        });
      }
    }

    return qb;
  }

  async search(filtros?: OrcamentoFiltroDto): Promise<Orcamento[]> {
    if (!filtros) {
      return this.findAll();
    }

    const qb = this.criarQueryBusca(filtros);
    const rows = await qb.getMany();
    return this.hydrateMany(rows);
  }

  async searchPaginado(
    filtros?: OrcamentoFiltroDto,
  ): Promise<{ itens: Orcamento[]; total: number }> {
    const { limit, skip } = normalizarPaginacao(filtros);
    const qb = this.criarQueryBusca(filtros);

    qb.orderBy('o.numero', 'DESC')
      .addOrderBy('o.id', 'DESC')
      .skip(skip)
      .take(limit);

    const [rows, total] = await qb.getManyAndCount();
    const itens = await this.hydrateMany(rows);
    return { itens, total };
  }

  async buscarAprovadosParaAgendamento(
    filtros?: BuscaSeletorQueryDto,
  ): Promise<{ itens: Orcamento[]; total: number }> {
    const { busca, limit } = normalizarBuscaSeletor(filtros);
    const qb = this.repo
      .createQueryBuilder('o')
      .where('o.situacao = :situacao', {
        situacao: SituacaoOrcamento.APROVADO,
      })
      .andWhere('o.possui_agendamento = false');

    if (busca) {
      const termoNumero = busca.replace(/^#?(?:orc-)?/i, '').trim();
      const buscaNumero =
        termoNumero.length > 0 ? `%${termoNumero}%` : `%${busca}%`;

      qb.andWhere(
        '(o.cliente_nome ILIKE :busca OR CAST(o.numero AS TEXT) ILIKE :buscaNumero OR o.tipo_servico ILIKE :busca OR o.cliente_endereco_obra ILIKE :busca)',
        {
          busca: `%${busca}%`,
          buscaNumero,
        },
      );
    }

    qb.orderBy('o.numero', 'DESC').addOrderBy('o.id', 'DESC').take(limit);

    const [rows, total] = await qb.getManyAndCount();
    const itens = await this.hydrateMany(rows);
    return { itens, total };
  }

  private parseInicioDia(valor: string): Date | null {
    if (/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
      const [y, m, d] = valor.split('-').map(Number);
      return new Date(y, m - 1, d, 0, 0, 0, 0);
    }
    const parsed = new Date(valor);
    return isNaN(parsed.getTime()) ? null : parsed;
  }

  private parseFimDia(valor: string): Date | null {
    if (/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
      const [y, m, d] = valor.split('-').map(Number);
      return new Date(y, m - 1, d, 23, 59, 59, 999);
    }
    const parsed = new Date(valor);
    return isNaN(parsed.getTime()) ? null : parsed;
  }

  async update(orcamento: Orcamento): Promise<Orcamento> {
    const exists = await this.repo.exist({ where: { id: orcamento.id } });
    if (!exists) {
      throw new Error(`Orçamento com ID ${orcamento.id} não encontrado`);
    }
    const saved = await this.repo.save(orcamentoToEntity(orcamento));
    await this.persistChildren(orcamento);
    const [hydrated] = await this.hydrateMany([saved]);
    return hydrated;
  }

  async delete(id: string): Promise<void> {
    await this.itemRepo.delete({ orcamentoId: id });
    await this.historicoRepo.delete({ orcamentoId: id });
    await this.repo.delete({ id });
  }
}
