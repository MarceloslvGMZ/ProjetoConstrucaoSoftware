import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AgendamentoEntity } from '../entities/agendamento.entity';
import { MaterialAgendamentoEntity } from '../entities/material-agendamento.entity';
import {
  agendamentoToEntity,
  agendamentoToModel,
  materialAgendamentoToEntity,
} from '../mappers/domain.mappers';
import { AgendamentoFiltroDto } from '../models/agenda/agendamento-filtro.dto';
import { Agendamento } from '../models/agenda/agendamento.model';

@Injectable()
export class AgendamentoRepository {
  constructor(
    @InjectRepository(AgendamentoEntity)
    private readonly repo: Repository<AgendamentoEntity>,
    @InjectRepository(MaterialAgendamentoEntity)
    private readonly materialRepo: Repository<MaterialAgendamentoEntity>,
  ) {}

  private async hydrate(entity: AgendamentoEntity): Promise<Agendamento> {
    const materiais = await this.materialRepo.find({
      where: { agendamentoId: entity.id },
    });
    return agendamentoToModel(entity, materiais);
  }

  private async persistMateriais(agendamento: Agendamento): Promise<void> {
    await this.materialRepo.delete({ agendamentoId: agendamento.id });
    if (agendamento.materiaisResumo.length) {
      await this.materialRepo.save(
        agendamento.materiaisResumo.map((m) =>
          materialAgendamentoToEntity(m, agendamento.id),
        ),
      );
    }
  }

  async create(agendamento: Agendamento): Promise<Agendamento> {
    const saved = await this.repo.save(agendamentoToEntity(agendamento));
    await this.persistMateriais(agendamento);
    return this.hydrate(saved);
  }

  async findAll(): Promise<Agendamento[]> {
    const rows = await this.repo.find();
    return Promise.all(rows.map((r) => this.hydrate(r)));
  }

  async findById(id: string): Promise<Agendamento | undefined> {
    const row = await this.repo.findOne({ where: { id } });
    return row ? this.hydrate(row) : undefined;
  }

  async findByOrcamentoId(
    orcamentoId: string,
  ): Promise<Agendamento | undefined> {
    const row = await this.repo.findOne({ where: { orcamentoId } });
    return row ? this.hydrate(row) : undefined;
  }

  async search(filtros?: AgendamentoFiltroDto): Promise<Agendamento[]> {
    if (!filtros) {
      return this.findAll();
    }

    const qb = this.repo.createQueryBuilder('a');

    if (filtros.cliente?.trim()) {
      qb.andWhere('LOWER(a.cliente_nome) LIKE LOWER(:cliente)', {
        cliente: `%${filtros.cliente.trim()}%`,
      });
    }

    if (filtros.situacao) {
      qb.andWhere('a.situacao = :situacao', { situacao: filtros.situacao });
    }

    if (filtros.data) {
      const dataFiltroStr = filtros.data.split('T')[0];
      qb.andWhere('DATE(a.data_inicio) = :dia', { dia: dataFiltroStr });
    }

    if (filtros.dataInicio) {
      qb.andWhere('a.data_inicio >= :inicio', {
        inicio: new Date(filtros.dataInicio),
      });
    }

    if (filtros.dataFim) {
      const fim = new Date(filtros.dataFim);
      fim.setHours(23, 59, 59, 999);
      qb.andWhere('a.data_inicio <= :fim', { fim });
    }

    const rows = await qb.getMany();
    return Promise.all(rows.map((r) => this.hydrate(r)));
  }

  async update(agendamento: Agendamento): Promise<Agendamento> {
    const exists = await this.repo.exist({ where: { id: agendamento.id } });
    if (!exists) {
      throw new Error(`Agendamento com ID ${agendamento.id} não encontrado`);
    }
    const saved = await this.repo.save(agendamentoToEntity(agendamento));
    await this.persistMateriais(agendamento);
    return this.hydrate(saved);
  }

  async delete(id: string): Promise<void> {
    await this.materialRepo.delete({ agendamentoId: id });
    await this.repo.delete({ id });
  }
}
