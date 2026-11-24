import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ItemOrcamentoEntity } from '../entities/item-orcamento.entity';
import { OrcamentoEntity } from '../entities/orcamento.entity';
import { OrcamentoHistoricoEntity } from '../entities/orcamento-historico.entity';
import {
  itemOrcamentoToEntity,
  orcamentoHistoricoToEntity,
  orcamentoToEntity,
  orcamentoToModel,
} from '../mappers/domain.mappers';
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

  async search(filtros?: OrcamentoFiltroDto): Promise<Orcamento[]> {
    if (!filtros) {
      return this.findAll();
    }

    const qb = this.repo.createQueryBuilder('o');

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
      const dataInicial = new Date(filtros.periodoInicial);
      qb.andWhere('COALESCE(o.data_emissao, o.criado_em) >= :inicio', {
        inicio: dataInicial,
      });
    }

    if (filtros.periodoFinal) {
      const dataFinal = new Date(filtros.periodoFinal);
      dataFinal.setHours(23, 59, 59, 999);
      qb.andWhere('COALESCE(o.data_emissao, o.criado_em) <= :fim', {
        fim: dataFinal,
      });
    }

    const rows = await qb.getMany();
    return Promise.all(rows.map((r) => this.hydrate(r)));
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
