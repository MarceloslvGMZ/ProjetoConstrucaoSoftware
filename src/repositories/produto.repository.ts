import { Injectable } from '@nestjs/common';
import { ProdutoFiltroDto } from '../models/produto/produto-filtro.dto';
import { Produto, ProdutoAuditLog } from '../models/produto/produto.model';

/**
 * Camada de persistência in-memory do Catálogo de Produtos (CU03 – Manter Produto).
 */
@Injectable()
export class ProdutoRepository {
  private readonly produtos: Produto[] = [];
  private readonly logsAuditoria: ProdutoAuditLog[] = [];

  create(produto: Produto): Promise<Produto> {
    this.produtos.push(produto);
    return Promise.resolve(produto);
  }

  findAll(): Promise<Produto[]> {
    return Promise.resolve([...this.produtos]);
  }

  findById(id: string): Promise<Produto | undefined> {
    return Promise.resolve(this.produtos.find((p) => p.id === id));
  }

  findByCodigo(codigo: string): Promise<Produto | undefined> {
    const normalizado = codigo.trim().toLowerCase();
    return Promise.resolve(
      this.produtos.find((p) => p.codigo.trim().toLowerCase() === normalizado),
    );
  }

  findByNome(nome: string): Promise<Produto | undefined> {
    const normalizado = nome.trim().toLowerCase();
    return Promise.resolve(
      this.produtos.find((p) => p.nome.trim().toLowerCase() === normalizado),
    );
  }

  search(filtros?: ProdutoFiltroDto): Promise<Produto[]> {
    if (!filtros) {
      return this.findAll();
    }

    const termoBusca = filtros.busca?.trim().toLowerCase();
    const categoriaFiltro = filtros.categoria?.trim().toLowerCase();

    return Promise.resolve(
      this.produtos.filter((produto) => {
        if (termoBusca) {
          const matchNome = produto.nome.toLowerCase().includes(termoBusca);
          const matchCodigo = produto.codigo.toLowerCase().includes(termoBusca);
          if (!matchNome && !matchCodigo) {
            return false;
          }
        }

        if (
          categoriaFiltro &&
          produto.categoria.trim().toLowerCase() !== categoriaFiltro
        ) {
          return false;
        }

        if (filtros.situacao && produto.situacao !== filtros.situacao) {
          return false;
        }

        return true;
      }),
    );
  }

  update(produto: Produto): Promise<Produto> {
    const index = this.produtos.findIndex((item) => item.id === produto.id);
    if (index === -1) {
      return Promise.reject(
        new Error(`Produto com ID ${produto.id} não encontrado`),
      );
    }
    this.produtos[index] = produto;
    return Promise.resolve(produto);
  }

  delete(id: string): Promise<void> {
    const index = this.produtos.findIndex((item) => item.id === id);
    if (index !== -1) {
      this.produtos.splice(index, 1);
    }
    return Promise.resolve();
  }

  registrarLog(log: ProdutoAuditLog): Promise<void> {
    this.logsAuditoria.push(log);
    return Promise.resolve();
  }

  listarLogs(): Promise<ProdutoAuditLog[]> {
    return Promise.resolve([...this.logsAuditoria]);
  }
}
