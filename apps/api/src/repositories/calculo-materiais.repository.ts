import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { CalculoMateriaisEntity } from '../entities/calculo-materiais.entity';
import { ComodoCalculoEntity } from '../entities/comodo-calculo.entity';
import { ItemCalculoEntity } from '../entities/item-calculo.entity';
import {
  calculoToEntity,
  calculoToModel,
  comodoToEntity,
  itemCalculoToEntity,
} from '../mappers/domain.mappers';
import { CalculoMateriais } from '../models/calculo-materiais/calculo-materiais.model';
import {
  BuscaSeletorQueryDto,
  normalizarBuscaSeletor,
} from '../models/common/busca-seletor-query.dto';

@Injectable()
export class CalculoMateriaisRepository {
  constructor(
    @InjectRepository(CalculoMateriaisEntity)
    private readonly repo: Repository<CalculoMateriaisEntity>,
    @InjectRepository(ComodoCalculoEntity)
    private readonly comodoRepo: Repository<ComodoCalculoEntity>,
    @InjectRepository(ItemCalculoEntity)
    private readonly itemRepo: Repository<ItemCalculoEntity>,
  ) {}

  private async hydrateMany(
    rows: CalculoMateriaisEntity[],
  ): Promise<CalculoMateriais[]> {
    if (rows.length === 0) {
      return [];
    }

    const ids = rows.map((r) => r.id);
    const [comodos, itens] = await Promise.all([
      this.comodoRepo.find({ where: { calculoId: In(ids) } }),
      this.itemRepo.find({ where: { calculoId: In(ids) } }),
    ]);

    const comodosPorCalculo = new Map<string, ComodoCalculoEntity[]>();
    for (const comodo of comodos) {
      const lista = comodosPorCalculo.get(comodo.calculoId) ?? [];
      lista.push(comodo);
      comodosPorCalculo.set(comodo.calculoId, lista);
    }

    const itensPorCalculo = new Map<string, ItemCalculoEntity[]>();
    for (const item of itens) {
      const lista = itensPorCalculo.get(item.calculoId) ?? [];
      lista.push(item);
      itensPorCalculo.set(item.calculoId, lista);
    }

    return rows.map((row) =>
      calculoToModel(
        row,
        comodosPorCalculo.get(row.id) ?? [],
        itensPorCalculo.get(row.id) ?? [],
      ),
    );
  }

  private async persistChildren(calculo: CalculoMateriais): Promise<void> {
    await this.comodoRepo.delete({ calculoId: calculo.id });
    await this.itemRepo.delete({ calculoId: calculo.id });
    if (calculo.comodos.length) {
      await this.comodoRepo.save(
        calculo.comodos.map((c) => comodoToEntity(c, calculo.id)),
      );
    }
    if (calculo.itens.length) {
      await this.itemRepo.save(
        calculo.itens.map((i) => itemCalculoToEntity(i, calculo.id)),
      );
    }
  }

  async create(calculo: CalculoMateriais): Promise<CalculoMateriais> {
    const saved = await this.repo.save(calculoToEntity(calculo));
    await this.persistChildren(calculo);
    const [hydrated] = await this.hydrateMany([saved]);
    return hydrated;
  }

  async update(calculo: CalculoMateriais): Promise<CalculoMateriais> {
    const exists = await this.repo.exist({ where: { id: calculo.id } });
    if (!exists) {
      throw new Error(`Cálculo de materiais '${calculo.id}' não encontrado`);
    }
    const saved = await this.repo.save(calculoToEntity(calculo));
    await this.persistChildren(calculo);
    const [hydrated] = await this.hydrateMany([saved]);
    return hydrated;
  }

  async findById(id: string): Promise<CalculoMateriais | undefined> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row) {
      return undefined;
    }
    const [hydrated] = await this.hydrateMany([row]);
    return hydrated;
  }

  async findAll(): Promise<CalculoMateriais[]> {
    const rows = await this.repo.find({ order: { dataCalculo: 'DESC' } });
    return this.hydrateMany(rows);
  }

  async buscarParaSeletor(
    filtros?: BuscaSeletorQueryDto,
  ): Promise<{ itens: CalculoMateriais[]; total: number }> {
    const { busca, limit } = normalizarBuscaSeletor(filtros);
    const qb = this.repo.createQueryBuilder('c');

    if (busca) {
      qb.andWhere(
        '(c.nome ILIKE :busca OR c.tipo_acabamento ILIKE :busca OR c.descricao_ambientes ILIKE :busca OR c.tipo_servico ILIKE :busca)',
        { busca: `%${busca}%` },
      );
    }

    qb.orderBy('c.dataCalculo', 'DESC').addOrderBy('c.id', 'DESC').take(limit);

    const [rows, total] = await qb.getManyAndCount();
    const itens = await this.hydrateMany(rows);
    return { itens, total };
  }
}
