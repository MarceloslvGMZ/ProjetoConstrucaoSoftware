import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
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

  private async hydrate(
    entity: CalculoMateriaisEntity,
  ): Promise<CalculoMateriais> {
    const [comodos, itens] = await Promise.all([
      this.comodoRepo.find({ where: { calculoId: entity.id } }),
      this.itemRepo.find({ where: { calculoId: entity.id } }),
    ]);
    return calculoToModel(entity, comodos, itens);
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
    return this.hydrate(saved);
  }

  async update(calculo: CalculoMateriais): Promise<CalculoMateriais> {
    const exists = await this.repo.exist({ where: { id: calculo.id } });
    if (!exists) {
      throw new Error(`Cálculo de materiais '${calculo.id}' não encontrado`);
    }
    const saved = await this.repo.save(calculoToEntity(calculo));
    await this.persistChildren(calculo);
    return this.hydrate(saved);
  }

  async findById(id: string): Promise<CalculoMateriais | undefined> {
    const row = await this.repo.findOne({ where: { id } });
    return row ? this.hydrate(row) : undefined;
  }

  async findAll(): Promise<CalculoMateriais[]> {
    const rows = await this.repo.find({ order: { dataCalculo: 'DESC' } });
    return Promise.all(rows.map((r) => this.hydrate(r)));
  }
}
