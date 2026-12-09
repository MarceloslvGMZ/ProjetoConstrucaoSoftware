import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, SelectQueryBuilder } from 'typeorm';
import { AgendamentoEntity } from '../entities/agendamento.entity';
import { MaterialAgendamentoEntity } from '../entities/material-agendamento.entity';
import {
  agendamentoToEntity,
  agendamentoToModel,
  materialAgendamentoToEntity,
} from '../mappers/domain.mappers';
import { AgendamentoFiltroDto } from '../models/agenda/agendamento-filtro.dto';
import { Agendamento } from '../models/agenda/agendamento.model';
import { normalizarPaginacao } from '../models/common/paginacao-query.dto';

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

  private criarQueryBusca(
    filtros?: AgendamentoFiltroDto,
  ): SelectQueryBuilder<AgendamentoEntity> {
    const qb = this.repo.createQueryBuilder('a');

    if (!filtros) {
      return qb;
    }

    if (filtros.cliente?.trim()) {
      qb.andWhere('LOWER(a.cliente_nome) LIKE LOWER(:cliente)', {
        cliente: `%${filtros.cliente.trim()}%`,
      });
    }

    if (filtros.situacao) {
      qb.andWhere('a.situacao = :situacao', { situacao: filtros.situacao });
    }

    if (filtros.data) {
      const inicioDia = this.parseInicioDia(filtros.data);
      const fimDia = this.parseFimDia(filtros.data);
      if (inicioDia && fimDia) {
        qb.andWhere(
          'a.data_inicio >= :inicioDia AND a.data_inicio <= :fimDia',
          {
            inicioDia,
            fimDia,
          },
        );
      }
    }

    if (filtros.dataInicio) {
      const inicio = this.parseInicioDia(filtros.dataInicio);
      if (inicio) {
        qb.andWhere('a.data_inicio >= :inicio', { inicio });
      }
    }

    if (filtros.dataFim) {
      const fim = this.parseFimDia(filtros.dataFim);
      if (fim) {
        qb.andWhere('a.data_inicio <= :fim', { fim });
      }
    }

    return qb;
  }

  async search(filtros?: AgendamentoFiltroDto): Promise<Agendamento[]> {
    if (!filtros) {
      return this.findAll();
    }

    const qb = this.criarQueryBusca(filtros);
    qb.orderBy('a.data_inicio', 'ASC');

    const rows = await qb.getMany();
    return Promise.all(rows.map((r) => this.hydrate(r)));
  }

  async searchPaginado(
    filtros?: AgendamentoFiltroDto,
  ): Promise<{ itens: Agendamento[]; total: number }> {
    const { limit, skip } = normalizarPaginacao(filtros);
    const qb = this.criarQueryBusca(filtros);

    qb.orderBy('a.data_inicio', 'ASC')
      .addOrderBy('a.id', 'ASC')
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
