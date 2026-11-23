import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ILike, Repository } from 'typeorm';
import { UsuarioEntity } from '../entities/usuario.entity';
import { usuarioToEntity, usuarioToModel } from '../mappers/domain.mappers';
import { Usuario } from '../models/usuario/usuario.model';

@Injectable()
export class UsuarioRepository {
  constructor(
    @InjectRepository(UsuarioEntity)
    private readonly repo: Repository<UsuarioEntity>,
  ) {}

  async create(usuario: Usuario): Promise<Usuario> {
    const saved = await this.repo.save(usuarioToEntity(usuario));
    return usuarioToModel(saved);
  }

  async findAll(): Promise<Usuario[]> {
    const rows = await this.repo.find();
    return rows.map(usuarioToModel);
  }

  async findById(id: string): Promise<Usuario | undefined> {
    const row = await this.repo.findOne({ where: { id } });
    return row ? usuarioToModel(row) : undefined;
  }

  async findByEmail(email: string): Promise<Usuario | undefined> {
    const row = await this.repo.findOne({
      where: { email: ILike(email.trim()) },
    });
    return row ? usuarioToModel(row) : undefined;
  }

  async findByNome(nome: string): Promise<Usuario | undefined> {
    const row = await this.repo.findOne({
      where: { nome: ILike(nome.trim()) },
    });
    return row ? usuarioToModel(row) : undefined;
  }

  async search(filtro?: string): Promise<Usuario[]> {
    if (!filtro?.trim()) {
      return this.findAll();
    }
    const termo = `%${filtro.trim()}%`;
    const rows = await this.repo.find({
      where: [{ nome: ILike(termo) }, { funcao: ILike(termo) }],
    });
    return rows.map(usuarioToModel);
  }

  async update(usuario: Usuario): Promise<Usuario> {
    const exists = await this.repo.exist({ where: { id: usuario.id } });
    if (!exists) {
      throw new Error(`Usuário ${usuario.id} não encontrado no repositório`);
    }
    const saved = await this.repo.save(usuarioToEntity(usuario));
    return usuarioToModel(saved);
  }
}
