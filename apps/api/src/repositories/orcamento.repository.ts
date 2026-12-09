import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, SelectQueryBuilder } from 'typeorm';
import { ItemOrcamentoEntity } from '../entities/item-orcamento.entity';
import { OrcamentoEntity } from '../entities/orcamento.entity';
import { OrcamentoHistoricoEntity } from '../entities/orcamento-historico.entity';
import {
  itemOrcamentoToEntity,
  orcamentoHistoricoToEntity,
  orcamentoToEntity,
  orcamentoToModel,
} from '../mappers/domain.mappers';
import { normalizarPaginacao } from '../models/common/paginacao-query.dto';
import { OrcamentoFiltroDto } from '../models/orcamento/orcamento-filtro.dto';
import { Orcamento } from '../models/orcamento/orcamento.model';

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

  private async hydrate(entity: OrcamentoEntity): Promise<Orcamento> {
    const [itens, historico] = await Promise.all([
      this.itemRepo.find({ where: { orcamentoId: entity.id } }),
      this.historicoRepo.find({
        where: { orcamentoId: entity.id },
        order: { dataHora: 'ASC' },
      }),
    ]);
    return orcamentoToModel(entity, itens, historico);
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
    return this.hydrate(saved);
  }

  async findAll(): Promise<Orcamento[]> {
    const rows = await this.repo.find();
    return Promise.all(rows.map((r) => this.hydrate(r)));
  }

  async findById(id: string): Promise<Orcamento | undefined> {
    const row = await this.repo.findOne({ where: { id } });
    return row ? this.hydrate(row) : undefined;
  }

  async findByNumero(numero: number): Promise<Orcamento | undefined> {
    const row = await this.repo.findOne({ where: { numero } });
    return row ? this.hydrate(row) : undefined;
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
    return Promise.all(rows.map((r) => this.hydrate(r)));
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
    const itens = await Promise.all(rows.map((r) => this.hydrate(r)));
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
    return this.hydrate(saved);
  }

  async delete(id: string): Promise<void> {
    await this.itemRepo.delete({ orcamentoId: id });
    await this.historicoRepo.delete({ orcamentoId: id });
    await this.repo.delete({ id });
  }
}
