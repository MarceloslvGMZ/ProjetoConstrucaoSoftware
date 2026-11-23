import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsWhere, ILike, Repository } from 'typeorm';
import { ProdutoEntity } from '../entities/produto.entity';
import { ProdutoHistoricoEntity } from '../entities/produto-historico.entity';
import {
  produtoHistoricoToEntity,
  produtoHistoricoToModel,
  produtoToEntity,
  produtoToModel,
} from '../mappers/domain.mappers';
import { ProdutoFiltroDto } from '../models/produto/produto-filtro.dto';
import { Produto, ProdutoAuditLog } from '../models/produto/produto.model';

@Injectable()
export class ProdutoRepository {
  constructor(
    @InjectRepository(ProdutoEntity)
    private readonly repo: Repository<ProdutoEntity>,
    @InjectRepository(ProdutoHistoricoEntity)
    private readonly historicoRepo: Repository<ProdutoHistoricoEntity>,
  ) {}

  private async withHistorico(entity: ProdutoEntity): Promise<Produto> {
    const logs = await this.historicoRepo.find({
      where: { produtoId: entity.id },
      order: { dataHora: 'ASC' },
    });
    return produtoToModel(entity, logs.map(produtoHistoricoToModel));
  }

  async create(produto: Produto): Promise<Produto> {
    const saved = await this.repo.save(produtoToEntity(produto));
    for (const log of produto.historico ?? []) {
      await this.historicoRepo.save(produtoHistoricoToEntity(log));
    }
    return this.withHistorico(saved);
  }

  async findAll(): Promise<Produto[]> {
    const rows = await this.repo.find();
    return Promise.all(rows.map((r) => this.withHistorico(r)));
  }

  async findById(id: string): Promise<Produto | undefined> {
    const row = await this.repo.findOne({ where: { id } });
    return row ? this.withHistorico(row) : undefined;
  }

  async findByCodigo(codigo: string): Promise<Produto | undefined> {
    const row = await this.repo
      .createQueryBuilder('p')
      .where('LOWER(TRIM(p.codigo)) = LOWER(:codigo)', {
        codigo: codigo.trim(),
      })
      .getOne();
    return row ? this.withHistorico(row) : undefined;
  }

  async findByNome(nome: string): Promise<Produto | undefined> {
    const row = await this.repo
      .createQueryBuilder('p')
      .where('LOWER(TRIM(p.nome)) = LOWER(:nome)', { nome: nome.trim() })
      .getOne();
    return row ? this.withHistorico(row) : undefined;
  }

  async search(filtros?: ProdutoFiltroDto): Promise<Produto[]> {
    if (!filtros) {
      return this.findAll();
    }

    const where: FindOptionsWhere<ProdutoEntity>[] = [];
    const termoBusca = filtros.busca?.trim();
    const categoriaFiltro = filtros.categoria?.trim();

    if (termoBusca) {
      const base: FindOptionsWhere<ProdutoEntity> = {};
      if (filtros.situacao) base.situacao = filtros.situacao;
      if (categoriaFiltro) base.categoria = ILike(categoriaFiltro);

      where.push({ ...base, nome: ILike(`%${termoBusca}%`) });
      where.push({ ...base, codigo: ILike(`%${termoBusca}%`) });
    } else {
      const base: FindOptionsWhere<ProdutoEntity> = {};
      if (filtros.situacao) base.situacao = filtros.situacao;
      if (categoriaFiltro) base.categoria = ILike(categoriaFiltro);
      where.push(base);
    }

    const rows = await this.repo.find({ where });
    return Promise.all(rows.map((r) => this.withHistorico(r)));
  }

  async update(produto: Produto): Promise<Produto> {
    const exists = await this.repo.exist({ where: { id: produto.id } });
    if (!exists) {
      throw new Error(`Produto com ID ${produto.id} não encontrado`);
    }
    const saved = await this.repo.save(produtoToEntity(produto));
    return this.withHistorico(saved);
  }

  async delete(id: string): Promise<void> {
    await this.historicoRepo.delete({ produtoId: id });
    await this.repo.delete({ id });
  }

  async registrarLog(log: ProdutoAuditLog): Promise<void> {
    await this.historicoRepo.save(produtoHistoricoToEntity(log));
  }

  async listarLogs(): Promise<ProdutoAuditLog[]> {
    const rows = await this.historicoRepo.find({
      order: { dataHora: 'ASC' },
    });
    return rows.map(produtoHistoricoToModel);
  }
}
