import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository, SelectQueryBuilder } from 'typeorm';
import { ProdutoEntity } from '../entities/produto.entity';
import { ProdutoHistoricoEntity } from '../entities/produto-historico.entity';
import {
  produtoHistoricoToEntity,
  produtoHistoricoToModel,
  produtoToEntity,
  produtoToModel,
} from '../mappers/domain.mappers';
import {
  BuscaSeletorQueryDto,
  normalizarBuscaSeletor,
} from '../models/common/busca-seletor-query.dto';
import { normalizarPaginacao } from '../models/common/paginacao-query.dto';
import { ProdutoFiltroDto } from '../models/produto/produto-filtro.dto';
import {
  Produto,
  ProdutoAuditLog,
  SituacaoProduto,
} from '../models/produto/produto.model';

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

  private async hydrateMany(rows: ProdutoEntity[]): Promise<Produto[]> {
    if (rows.length === 0) {
      return [];
    }

    const ids = rows.map((r) => r.id);
    const logs = await this.historicoRepo.find({
      where: { produtoId: In(ids) },
      order: { dataHora: 'ASC' },
    });

    const logsPorProduto = new Map<string, ProdutoAuditLog[]>();
    for (const log of logs) {
      const lista = logsPorProduto.get(log.produtoId) ?? [];
      lista.push(produtoHistoricoToModel(log));
      logsPorProduto.set(log.produtoId, lista);
    }

    return rows.map((row) =>
      produtoToModel(row, logsPorProduto.get(row.id) ?? []),
    );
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

  async count(): Promise<number> {
    return this.repo.count();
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

  private criarQueryBusca(
    filtros?: ProdutoFiltroDto,
  ): SelectQueryBuilder<ProdutoEntity> {
    const qb = this.repo.createQueryBuilder('p');
    if (!filtros) {
      return qb;
    }

    const termoBusca = filtros.busca?.trim();
    if (termoBusca) {
      qb.andWhere('(p.nome ILIKE :busca OR p.codigo ILIKE :busca)', {
        busca: `%${termoBusca}%`,
      });
    }

    const categoriaFiltro = filtros.categoria?.trim();
    if (categoriaFiltro) {
      qb.andWhere('p.categoria ILIKE :categoria', {
        categoria: categoriaFiltro,
      });
    }

    if (filtros.situacao) {
      qb.andWhere('p.situacao = :situacao', { situacao: filtros.situacao });
    }

    return qb;
  }

  async search(filtros?: ProdutoFiltroDto): Promise<Produto[]> {
    if (!filtros) {
      return this.findAll();
    }

    const rows = await this.criarQueryBusca(filtros).getMany();
    return Promise.all(rows.map((r) => this.withHistorico(r)));
  }

  async searchPaginado(
    filtros?: ProdutoFiltroDto,
  ): Promise<{ itens: Produto[]; total: number }> {
    const { limit, skip } = normalizarPaginacao(filtros);
    const qb = this.criarQueryBusca(filtros);

    qb.orderBy('p.nome', 'ASC')
      .addOrderBy('p.id', 'ASC')
      .skip(skip)
      .take(limit);

    const [rows, total] = await qb.getManyAndCount();
    const itens = await Promise.all(rows.map((r) => this.withHistorico(r)));
    return { itens, total };
  }

  async buscarAtivosParaSeletor(
    filtros?: BuscaSeletorQueryDto,
  ): Promise<{ itens: Produto[]; total: number }> {
    const { busca, limit } = normalizarBuscaSeletor(filtros);
    const qb = this.repo
      .createQueryBuilder('p')
      .where('p.situacao = :situacao', { situacao: SituacaoProduto.ATIVO });

    if (busca) {
      qb.andWhere('(p.nome ILIKE :busca OR p.codigo ILIKE :busca)', {
        busca: `%${busca}%`,
      });
    }

    const [rows, total] = await qb
      .orderBy('p.nome', 'ASC')
      .addOrderBy('p.id', 'ASC')
      .take(limit)
      .getManyAndCount();

    const itens = await this.hydrateMany(rows);
    return { itens, total };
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
