import { Test, TestingModule } from '@nestjs/testing';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import {
  PaginacaoQueryDto,
  calcularPaginacao,
  normalizarPaginacao,
} from '../../../src/models/common/paginacao-query.dto';
import { AgendamentoFiltroDto } from '../../../src/models/agenda/agendamento-filtro.dto';
import { OrcamentoFiltroDto } from '../../../src/models/orcamento/orcamento-filtro.dto';
import { UsuarioFiltroDto } from '../../../src/models/usuario/usuario-filtro.dto';
import { FuncaoUsuario } from '../../../src/models/usuario/usuario.model';
import { UsuarioRepository } from '../../../src/repositories/usuario.repository';
import { UsuarioService } from '../../../src/services/usuario.service';
import { FakeUsuarioRepository } from '../../helpers/fake-repositories';

describe('UsuarioService (CU01 – Manter Usuário) & PaginacaoQueryDto', () => {
  let usuarioService: UsuarioService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsuarioService,
        { provide: UsuarioRepository, useClass: FakeUsuarioRepository },
      ],
    }).compile();

    usuarioService = module.get<UsuarioService>(UsuarioService);
  });

  describe('PaginacaoQueryDto e helpers', () => {
    it('aceita page e limit em string numérica e transforma para number', () => {
      const dto = plainToInstance(PaginacaoQueryDto, {
        page: '2',
        limit: '10',
      });

      const erros = validateSync(dto);

      expect(erros).toHaveLength(0);
      expect(dto.page).toBe(2);
      expect(dto.limit).toBe(10);
    });

    it('rejeita page igual a 0 e limit acima de 100', () => {
      const dtoPageInvalido = plainToInstance(PaginacaoQueryDto, { page: 0 });
      const errosPage = validateSync(dtoPageInvalido);
      expect(errosPage.length).toBeGreaterThan(0);

      const dtoLimitInvalido = plainToInstance(PaginacaoQueryDto, {
        limit: 101,
      });
      const errosLimit = validateSync(dtoLimitInvalido);
      expect(errosLimit.length).toBeGreaterThan(0);
    });

    it('aceita page e limit nos DTOs de filtro com whitelist e forbidNonWhitelisted', () => {
      const usuarioFiltro = plainToInstance(UsuarioFiltroDto, {
        filtro: 'Vendas',
        page: '2',
        limit: '10',
      });
      const orcamentoFiltro = plainToInstance(OrcamentoFiltroDto, {
        cliente: 'Carlos',
        page: '1',
        limit: '20',
      });
      const agendamentoFiltro = plainToInstance(AgendamentoFiltroDto, {
        cliente: 'Marina',
        page: '3',
        limit: '15',
      });

      const opts = { whitelist: true, forbidNonWhitelisted: true };
      expect(validateSync(usuarioFiltro, opts)).toHaveLength(0);
      expect(validateSync(orcamentoFiltro, opts)).toHaveLength(0);
      expect(validateSync(agendamentoFiltro, opts)).toHaveLength(0);
      expect(usuarioFiltro.page).toBe(2);
      expect(orcamentoFiltro.limit).toBe(20);
      expect(agendamentoFiltro.page).toBe(3);
    });

    it('normaliza paginação padrão e limita entre 1 e 100', () => {
      expect(normalizarPaginacao()).toEqual({ page: 1, limit: 10, skip: 0 });
      expect(normalizarPaginacao({ page: 3, limit: 250 })).toEqual({
        page: 3,
        limit: 100,
        skip: 200,
      });
      expect(normalizarPaginacao({ page: 0, limit: 0 })).toEqual({
        page: 1,
        limit: 1,
        skip: 0,
      });
      expect(calcularPaginacao(0, 1, 10)).toEqual({
        total: 0,
        page: 1,
        limit: 10,
        totalPages: 0,
      });
    });
  });

  describe('listar com paginação', () => {
    it('retorna lista vazia com totalPages 0 quando não há usuários', async () => {
      const resultado = await usuarioService.listar();

      expect(resultado.total).toBe(0);
      expect(resultado.page).toBe(1);
      expect(resultado.limit).toBe(10);
      expect(resultado.totalPages).toBe(0);
      expect(resultado.usuarios).toEqual([]);
    });

    it('pagina 12 usuários ordenados por nome ASC e respeita página fora do intervalo', async () => {
      for (let i = 12; i >= 1; i -= 1) {
        const codigo = String(i).padStart(2, '0');
        await usuarioService.criar({
          nome: `Usuario ${codigo}`,
          email: `usuario${codigo}@forros.com`,
          senha: '123456',
          funcao: i % 2 === 0 ? FuncaoUsuario.VENDAS : FuncaoUsuario.INSTALACAO,
        });
      }

      const pagina2 = await usuarioService.listar({ page: 2, limit: 5 });

      expect(pagina2.total).toBe(12);
      expect(pagina2.page).toBe(2);
      expect(pagina2.limit).toBe(5);
      expect(pagina2.totalPages).toBe(3);
      expect(pagina2.usuarios).toHaveLength(5);
      expect(pagina2.usuarios.map((u) => u.nome)).toEqual([
        'Usuario 06',
        'Usuario 07',
        'Usuario 08',
        'Usuario 09',
        'Usuario 10',
      ]);

      const paginaFora = await usuarioService.listar({ page: 99, limit: 5 });

      expect(paginaFora.usuarios).toHaveLength(0);
      expect(paginaFora.total).toBe(12);
      expect(paginaFora.totalPages).toBe(3);
      expect(paginaFora.page).toBe(99);
      expect(paginaFora.limit).toBe(5);
    });

    it('mantém compatibilidade ao receber filtro como string', async () => {
      await usuarioService.criar({
        nome: 'Carlos Vendedor',
        email: 'carlos@forros.com',
        senha: '123456',
        funcao: FuncaoUsuario.VENDAS,
      });
      await usuarioService.criar({
        nome: 'Pedro Instalador',
        email: 'pedro@forros.com',
        senha: '123456',
        funcao: FuncaoUsuario.INSTALACAO,
      });

      const resultado = await usuarioService.listar('Vendas');

      expect(resultado.total).toBe(1);
      expect(resultado.page).toBe(1);
      expect(resultado.limit).toBe(10);
      expect(resultado.totalPages).toBe(1);
      expect(resultado.usuarios.map((u) => u.nome)).toEqual([
        'Carlos Vendedor',
      ]);
    });
  });
});
