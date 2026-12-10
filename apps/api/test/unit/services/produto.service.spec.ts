import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { UsuarioAutenticado } from '../../../src/auth/usuario-autenticado';
import { MotivoEntradaEstoque } from '../../../src/models/estoque/estoque.model';
import {
  ClienteOrcamento,
  ItemOrcamentoCalculado,
  Orcamento,
  SituacaoOrcamento,
} from '../../../src/models/orcamento/orcamento.model';
import { CreateProdutoDto } from '../../../src/models/produto/create-produto.dto';
import { ProdutoFiltroDto } from '../../../src/models/produto/produto-filtro.dto';
import { SituacaoProduto } from '../../../src/models/produto/produto.model';
import { UpdateProdutoDto } from '../../../src/models/produto/update-produto.dto';
import { EstoqueRepository } from '../../../src/repositories/estoque.repository';
import { OrcamentoRepository } from '../../../src/repositories/orcamento.repository';
import { ProdutoRepository } from '../../../src/repositories/produto.repository';
import { EstoqueService } from '../../../src/services/estoque.service';
import { ProdutoService } from '../../../src/services/produto.service';
import {
  FakeEstoqueRepository,
  FakeOrcamentoRepository,
  FakeProdutoRepository,
} from '../../helpers/fake-repositories';

describe('ProdutoService (CU03 – Manter Produto)', () => {
  let produtoService: ProdutoService;
  let estoqueService: EstoqueService;
  let estoqueRepository: EstoqueRepository;
  let orcamentoRepository: OrcamentoRepository;

  const usuarioMock: UsuarioAutenticado = {
    id: 'user-admin-1',
    nome: 'Administrador Teste',
    email: 'admin@forros.com',
    funcao: 'Administrador',
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProdutoService,
        EstoqueService,
        { provide: ProdutoRepository, useClass: FakeProdutoRepository },
        { provide: EstoqueRepository, useClass: FakeEstoqueRepository },
        { provide: OrcamentoRepository, useClass: FakeOrcamentoRepository },
      ],
    }).compile();

    produtoService = module.get<ProdutoService>(ProdutoService);
    estoqueService = module.get<EstoqueService>(EstoqueService);
    estoqueRepository = module.get<EstoqueRepository>(EstoqueRepository);
    orcamentoRepository = module.get<OrcamentoRepository>(OrcamentoRepository);
  });

  it('deve ser instanciado corretamente', () => {
    expect(produtoService).toBeDefined();
  });

  describe('criar (UC02)', () => {
    it('deve cadastrar novo produto com situação Ativo, criar estoque com saldo zero e registrar log', async () => {
      const dto: CreateProdutoDto = {
        codigo: 'PVC-200-6M',
        nome: 'Régua de PVC Branco 20cm x 6m',
        categoria: 'Forro de PVC',
        unidadeMedida: 'barra',
        valorUnitario: 35.0,
        coeficienteConsumo: 0.85,
        descricao: 'Régua de PVC branco liso 8mm',
      };

      const criado = await produtoService.criar(dto, usuarioMock);

      expect(criado).toBeDefined();
      expect(criado.id).toBeDefined();
      expect(criado.codigo).toBe('PVC-200-6M');
      expect(criado.nome).toBe('Régua de PVC Branco 20cm x 6m');
      expect(criado.situacao).toBe(SituacaoProduto.ATIVO);
      expect(criado.saldoEstoque).toBe(0);
      expect(criado.historico).toHaveLength(1);
      expect(criado.historico[0].acao).toBe('INCLUSAO');

      const saldo = await estoqueRepository.obterSaldoPorProdutoId(criado.id);
      expect(saldo).toBeDefined();
      expect(saldo?.quantidadeAtual).toBe(0);
    });

    it('deve rejeitar cadastro quando o código já estiver cadastrado (RN01 / UC02 FA3)', async () => {
      const dto: CreateProdutoDto = {
        codigo: 'DRY-120-180',
        nome: 'Placa Drywall Standard',
        categoria: 'Placas de Drywall',
        unidadeMedida: 'placa',
        valorUnitario: 65.0,
      };

      await produtoService.criar(dto, usuarioMock);

      await expect(
        produtoService.criar(
          {
            ...dto,
            codigo: 'dry-120-180', // case-insensitive
            nome: 'Outra Placa Drywall',
          },
          usuarioMock,
        ),
      ).rejects.toThrow(ConflictException);
    });

    it('deve alertar quando o nome já existir e permitir salvar após confirmação explícita (RN01 / UC02 FA4)', async () => {
      const dtoBase: CreateProdutoDto = {
        codigo: 'PAR-GN-25',
        nome: 'Parafuso Drywall GN 25',
        categoria: 'Parafusos e Fixadores',
        unidadeMedida: 'caixa',
        valorUnitario: 42.0,
      };

      await produtoService.criar(dtoBase, usuarioMock);

      // Sem confirmação: deve lançar ConflictException solicitando confirmação
      await expect(
        produtoService.criar(
          {
            ...dtoBase,
            codigo: 'PAR-GN-25-B',
          },
          usuarioMock,
        ),
      ).rejects.toThrow(ConflictException);

      // Com confirmação explícita: deve permitir o cadastro
      const confirmado = await produtoService.criar(
        {
          ...dtoBase,
          codigo: 'PAR-GN-25-B',
          confirmarNomeDuplicado: true,
        },
        usuarioMock,
      );

      expect(confirmado.codigo).toBe('PAR-GN-25-B');
      expect(confirmado.nome).toBe('Parafuso Drywall GN 25');
    });

    it('deve rejeitar valor unitário menor ou igual a zero ou coeficiente negativo (RN02 / UC02 FA2)', async () => {
      await expect(
        produtoService.criar(
          {
            codigo: 'INV-01',
            nome: 'Produto Valor Zero',
            categoria: 'Acessórios',
            unidadeMedida: 'unidade',
            valorUnitario: 0,
          },
          usuarioMock,
        ),
      ).rejects.toThrow(BadRequestException);

      await expect(
        produtoService.criar(
          {
            codigo: 'INV-02',
            nome: 'Produto Coeficiente Negativo',
            categoria: 'Acessórios',
            unidadeMedida: 'unidade',
            valorUnitario: 10,
            coeficienteConsumo: -0.5,
          },
          usuarioMock,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('deve definir limiteMinimoEstoque padrão como 30 quando omitido', async () => {
      const criado = await produtoService.criar(
        {
          codigo: 'LIM-PADRAO',
          nome: 'Produto Limite Padrão',
          categoria: 'Forro de PVC',
          unidadeMedida: 'barra',
          valorUnitario: 25,
        },
        usuarioMock,
      );

      expect(criado.limiteMinimoEstoque).toBe(30);
    });

    it('deve preservar limiteMinimoEstoque igual a 0 quando informado explicitamente', async () => {
      const criado = await produtoService.criar(
        {
          codigo: 'LIM-ZERO',
          nome: 'Produto Limite Zero',
          categoria: 'Forro de PVC',
          unidadeMedida: 'barra',
          valorUnitario: 25,
          limiteMinimoEstoque: 0,
        },
        usuarioMock,
      );

      expect(criado.limiteMinimoEstoque).toBe(0);

      const buscado = await produtoService.buscarPorId(criado.id);
      expect(buscado.limiteMinimoEstoque).toBe(0);
    });

    it('deve rejeitar limiteMinimoEstoque negativo na criação com campo limiteMinimoEstoque', async () => {
      let erroCapturado: unknown;
      try {
        await produtoService.criar(
          {
            codigo: 'LIM-NEG',
            nome: 'Produto Limite Negativo',
            categoria: 'Acessórios',
            unidadeMedida: 'unidade',
            valorUnitario: 10,
            limiteMinimoEstoque: -1,
          },
          usuarioMock,
        );
      } catch (err) {
        erroCapturado = err;
      }

      expect(erroCapturado).toBeInstanceOf(BadRequestException);
      expect((erroCapturado as BadRequestException).getResponse()).toEqual(
        expect.objectContaining({ campo: 'limiteMinimoEstoque' }),
      );
    });

    it('deve validar limiteMinimoEstoque e paginação nos DTOs com whitelist e forbidNonWhitelisted', () => {
      const opts = { whitelist: true, forbidNonWhitelisted: true };

      const createValido = plainToInstance(CreateProdutoDto, {
        codigo: 'DTO-01',
        nome: 'Produto DTO',
        categoria: 'Forro de PVC',
        unidadeMedida: 'barra',
        valorUnitario: 20,
        limiteMinimoEstoque: 0,
      });
      expect(validateSync(createValido, opts)).toHaveLength(0);

      const createInvalido = plainToInstance(CreateProdutoDto, {
        codigo: 'DTO-02',
        nome: 'Produto DTO Inválido',
        categoria: 'Forro de PVC',
        unidadeMedida: 'barra',
        valorUnitario: 20,
        limiteMinimoEstoque: -1,
      });
      expect(validateSync(createInvalido, opts).length).toBeGreaterThan(0);

      const updateValido = plainToInstance(UpdateProdutoDto, {
        limiteMinimoEstoque: 12,
      });
      expect(validateSync(updateValido, opts)).toHaveLength(0);

      const updateInvalido = plainToInstance(UpdateProdutoDto, {
        limiteMinimoEstoque: -1,
      });
      expect(validateSync(updateInvalido, opts).length).toBeGreaterThan(0);

      const filtroValido = plainToInstance(ProdutoFiltroDto, {
        busca: 'PVC',
        page: '2',
        limit: '5',
      });
      expect(validateSync(filtroValido, opts)).toHaveLength(0);
      expect(filtroValido.page).toBe(2);
      expect(filtroValido.limit).toBe(5);
    });
  });

  describe('listar e consultar (UC01)', () => {
    it('deve retornar mensagem "Nenhum produto cadastrado" quando catálogo estiver vazio (UC01 FA1)', async () => {
      const resultado = await produtoService.listar();
      expect(resultado.total).toBe(0);
      expect(resultado.page).toBe(1);
      expect(resultado.limit).toBe(10);
      expect(resultado.totalPages).toBe(0);
      expect(resultado.produtos).toHaveLength(0);
      expect(resultado.mensagem).toBe('Nenhum produto cadastrado');
    });

    it('deve filtrar produtos por busca (nome ou código), categoria e situação (UC01 R2 / FA2)', async () => {
      const p1 = await produtoService.criar(
        {
          codigo: 'PVC-001',
          nome: 'Régua PVC Branco',
          categoria: 'Forro de PVC',
          unidadeMedida: 'barra',
          valorUnitario: 35,
        },
        usuarioMock,
      );

      const p2 = await produtoService.criar(
        {
          codigo: 'PER-002',
          nome: 'Perfil Cantoneira 6m',
          categoria: 'Perfis e Acabamentos',
          unidadeMedida: 'barra',
          valorUnitario: 25,
        },
        usuarioMock,
      );

      await produtoService.atualizar(
        p2.id,
        { situacao: SituacaoProduto.INATIVO },
        usuarioMock,
      );

      const buscaCodigo = await produtoService.listar({ busca: 'PVC-001' });
      expect(buscaCodigo.total).toBe(1);
      expect(buscaCodigo.totalPages).toBe(1);
      expect(buscaCodigo.produtos[0].id).toBe(p1.id);

      const filtroInativos = await produtoService.listar({
        situacao: SituacaoProduto.INATIVO,
      });
      expect(filtroInativos.total).toBe(1);
      expect(filtroInativos.produtos[0].id).toBe(p2.id);

      const buscaSemResultado = await produtoService.listar({
        busca: 'INEXISTENTE-999',
      });
      expect(buscaSemResultado.total).toBe(0);
      expect(buscaSemResultado.totalPages).toBe(0);
      expect(buscaSemResultado.mensagem).toBe('Nenhum produto encontrado');
    });

    it('deve paginar 12 produtos ordenados por nome ASC e respeitar página fora do intervalo', async () => {
      for (let i = 12; i >= 1; i -= 1) {
        const numero = String(i).padStart(2, '0');
        await produtoService.criar(
          {
            codigo: `PROD-${numero}`,
            nome: `Produto ${numero}`,
            categoria: 'Forro de PVC',
            unidadeMedida: 'barra',
            valorUnitario: 30 + i,
          },
          usuarioMock,
        );
      }

      const pagina2 = await produtoService.listar({ page: 2, limit: 5 });

      expect(pagina2.total).toBe(12);
      expect(pagina2.page).toBe(2);
      expect(pagina2.limit).toBe(5);
      expect(pagina2.totalPages).toBe(3);
      expect(pagina2.mensagem).toBeUndefined();
      expect(pagina2.produtos).toHaveLength(5);
      expect(pagina2.produtos.map((p) => p.nome)).toEqual([
        'Produto 06',
        'Produto 07',
        'Produto 08',
        'Produto 09',
        'Produto 10',
      ]);

      const paginaFora = await produtoService.listar({ page: 99, limit: 5 });

      expect(paginaFora.total).toBe(12);
      expect(paginaFora.page).toBe(99);
      expect(paginaFora.limit).toBe(5);
      expect(paginaFora.totalPages).toBe(3);
      expect(paginaFora.produtos).toHaveLength(0);
      expect(paginaFora.mensagem).toBeUndefined();
    });
  });

  describe('atualizar, inativar e reativar (UC03 e UC04)', () => {
    it('deve atualizar dados cadastrais, ocultar produto inativo das novas seleções e permitir reativação (RN04)', async () => {
      const criado = await produtoService.criar(
        {
          codigo: 'EME-H-6M',
          nome: 'Emenda H de PVC 6m',
          categoria: 'Perfis e Acabamentos',
          unidadeMedida: 'barra',
          valorUnitario: 30,
        },
        usuarioMock,
      );

      const inativado = await produtoService.atualizar(
        criado.id,
        {
          valorUnitario: 32.5,
          situacao: SituacaoProduto.INATIVO,
        },
        usuarioMock,
      );

      expect(inativado.valorUnitario).toBe(32.5);
      expect(inativado.situacao).toBe(SituacaoProduto.INATIVO);
      expect(inativado.historico.some((h) => h.acao === 'INATIVACAO')).toBe(
        true,
      );

      // RN04: Não deve aparecer em listarAtivos()
      const ativosAposInativar = await produtoService.listarAtivos();
      expect(ativosAposInativar.itens.some((p) => p.id === criado.id)).toBe(
        false,
      );
      expect(ativosAposInativar.total).toBe(0);
      expect(ativosAposInativar.limit).toBe(20);

      // R5: Deve permanecer disponível para consulta de detalhes
      const consultaDetalhe = await produtoService.buscarPorId(criado.id);
      expect(consultaDetalhe.situacao).toBe(SituacaoProduto.INATIVO);

      // UC04 FA2: Reativar produto
      const reativado = await produtoService.atualizar(
        criado.id,
        { situacao: SituacaoProduto.ATIVO },
        usuarioMock,
      );
      expect(reativado.situacao).toBe(SituacaoProduto.ATIVO);
      expect(reativado.historico.some((h) => h.acao === 'REATIVACAO')).toBe(
        true,
      );

      const ativosAposReativar = await produtoService.listarAtivos();
      expect(ativosAposReativar.itens.some((p) => p.id === criado.id)).toBe(
        true,
      );
      expect(ativosAposReativar.total).toBe(1);
      expect(ativosAposReativar.limit).toBe(20);
    });

    it('deve atualizar limiteMinimoEstoque de 30 para 12, preservar quando omitido e permitir zerar para 0', async () => {
      const criado = await produtoService.criar(
        {
          codigo: 'LIM-UPD',
          nome: 'Produto Atualizar Limite',
          categoria: 'Forro de PVC',
          unidadeMedida: 'barra',
          valorUnitario: 30,
        },
        usuarioMock,
      );
      expect(criado.limiteMinimoEstoque).toBe(30);

      const atualizado = await produtoService.atualizar(
        criado.id,
        { limiteMinimoEstoque: 12 },
        usuarioMock,
      );
      expect(atualizado.limiteMinimoEstoque).toBe(12);

      const buscado12 = await produtoService.buscarPorId(criado.id);
      expect(buscado12.limiteMinimoEstoque).toBe(12);

      const semAlterarLimite = await produtoService.atualizar(
        criado.id,
        { nome: 'Produto Atualizar Limite Renomeado' },
        usuarioMock,
      );
      expect(semAlterarLimite.limiteMinimoEstoque).toBe(12);

      const zerado = await produtoService.atualizar(
        criado.id,
        { limiteMinimoEstoque: 0 },
        usuarioMock,
      );
      expect(zerado.limiteMinimoEstoque).toBe(0);
    });

    it('deve rejeitar limiteMinimoEstoque negativo na atualização com campo limiteMinimoEstoque', async () => {
      const criado = await produtoService.criar(
        {
          codigo: 'LIM-UPD-NEG',
          nome: 'Produto Limite Negativo Update',
          categoria: 'Forro de PVC',
          unidadeMedida: 'barra',
          valorUnitario: 30,
        },
        usuarioMock,
      );

      let erroCapturado: unknown;
      try {
        await produtoService.atualizar(
          criado.id,
          { limiteMinimoEstoque: -1 },
          usuarioMock,
        );
      } catch (err) {
        erroCapturado = err;
      }

      expect(erroCapturado).toBeInstanceOf(BadRequestException);
      expect((erroCapturado as BadRequestException).getResponse()).toEqual(
        expect.objectContaining({ campo: 'limiteMinimoEstoque' }),
      );
    });
  });

  describe('excluir (UC05 / RN03)', () => {
    it('deve excluir produto sem movimentações e sem vínculo com orçamento, removendo estoque zero e registrando log', async () => {
      const criado = await produtoService.criar(
        {
          codigo: 'TMP-001',
          nome: 'Produto Temporário',
          categoria: 'Acessórios',
          unidadeMedida: 'unidade',
          valorUnitario: 15,
        },
        usuarioMock,
      );

      await produtoService.excluir(criado.id, usuarioMock);

      await expect(produtoService.buscarPorId(criado.id)).rejects.toThrow(
        NotFoundException,
      );

      const saldoRemovido = await estoqueRepository.obterSaldoPorProdutoId(
        criado.id,
      );
      expect(saldoRemovido).toBeUndefined();

      const logs = await produtoService.listarLogs();
      expect(
        logs.some(
          (l) => l.produtoCodigo === 'TMP-001' && l.acao === 'EXCLUSAO',
        ),
      ).toBe(true);
    });

    it('deve impedir exclusão de produto que possui movimentações de estoque e orientar inativação (RN03 / UC05 FE1)', async () => {
      const criado = await produtoService.criar(
        {
          codigo: 'MOV-001',
          nome: 'Produto Com Movimentação',
          categoria: 'Forro de PVC',
          unidadeMedida: 'barra',
          valorUnitario: 35,
        },
        usuarioMock,
      );

      await estoqueService.registrarEntrada(
        {
          produtoId: criado.id,
          quantidade: 10,
          motivo: MotivoEntradaEstoque.COMPRA,
        },
        usuarioMock,
      );

      await expect(
        produtoService.excluir(criado.id, usuarioMock),
      ).rejects.toThrow(BadRequestException);
    });

    it('deve impedir exclusão de produto vinculado a um orçamento e orientar inativação (RN03 / UC05 FE1)', async () => {
      const criado = await produtoService.criar(
        {
          codigo: 'ORC-ITEM-01',
          nome: 'Régua de PVC Branco 20cm x 6m (sob medida)',
          categoria: 'Forro de PVC',
          unidadeMedida: 'barra',
          valorUnitario: 35,
        },
        usuarioMock,
      );

      const agora = new Date();
      await orcamentoRepository.create(
        new Orcamento({
          id: 'orc-1',
          numero: 1001,
          calculoMateriaisId: 'calc-pvc-001',
          cliente: new ClienteOrcamento({
            nome: 'Cliente Teste',
            telefone: '11999999999',
            enderecoObra: 'Rua A, 10',
          }),
          tipoServico: 'Forro de PVC',
          descricaoObra: 'Sala',
          itens: [
            new ItemOrcamentoCalculado({
              descricao: 'Régua de PVC Branco 20cm x 6m (sob medida)',
              quantidade: 10,
              unidade: 'barra',
              valorUnitarioEstimado: 35,
              valorTotal: 350,
            }),
          ],
          valorMateriais: 350,
          valorMaoDeObra: 200,
          valorTotal: 550,
          dataValidade: agora,
          situacao: SituacaoOrcamento.EMITIDO,
          criadoPorId: usuarioMock.id,
          criadoPorNome: usuarioMock.nome,
          criadoEm: agora,
          atualizadoEm: agora,
        }),
      );

      await expect(
        produtoService.excluir(criado.id, usuarioMock),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('listarAtivos (seletor)', () => {
    it('deve limitar em 20 por padrão, ordenar por nome ASC e id ASC, excluir inativos e buscar por código ou nome preservando saldoEstoque e historico', async () => {
      const inativo = await produtoService.criar(
        {
          codigo: 'COD-00',
          nome: 'Produto 00 Inativo',
          categoria: 'Forro de PVC',
          unidadeMedida: 'barra',
          valorUnitario: 20,
        },
        usuarioMock,
      );
      await produtoService.atualizar(
        inativo.id,
        { situacao: SituacaoProduto.INATIVO },
        usuarioMock,
      );

      // Cria 25 produtos ativos em ordem inversa para validar ordenação por nome ASC
      const criadosIdsByCodigo = new Map<string, string>();
      for (let i = 25; i >= 1; i--) {
        const sufixo = String(i).padStart(2, '0');
        const criado = await produtoService.criar(
          {
            codigo: `COD-${sufixo}`,
            nome: `Produto ${sufixo}`,
            categoria: 'Forro de PVC',
            unidadeMedida: 'barra',
            valorUnitario: 30 + i,
          },
          usuarioMock,
        );
        criadosIdsByCodigo.set(criado.codigo, criado.id);
      }

      const idCod23 = criadosIdsByCodigo.get('COD-23')!;
      await estoqueService.registrarEntrada(
        {
          produtoId: idCod23,
          quantidade: 14,
          motivo: MotivoEntradaEstoque.COMPRA,
        },
        usuarioMock,
      );

      const padrao = await produtoService.listarAtivos();
      expect(padrao.itens).toHaveLength(20);
      expect(padrao.total).toBe(25);
      expect(padrao.limit).toBe(20);
      expect(padrao.itens.some((p) => p.id === inativo.id)).toBe(false);
      expect(padrao.itens.map((p) => p.codigo)).toEqual(
        Array.from(
          { length: 20 },
          (_, idx) => `COD-${String(idx + 1).padStart(2, '0')}`,
        ),
      );

      const porCodigo = await produtoService.listarAtivos({
        busca: 'COD-23',
        limit: 5,
      });
      expect(porCodigo.total).toBe(1);
      expect(porCodigo.limit).toBe(5);
      expect(porCodigo.itens).toHaveLength(1);
      expect(porCodigo.itens[0].id).toBe(idCod23);
      expect(porCodigo.itens[0].saldoEstoque).toBe(14);
      expect(porCodigo.itens[0].historico.length).toBeGreaterThanOrEqual(1);
      expect(porCodigo.itens[0].historico[0].acao).toBe('INCLUSAO');

      const porNome = await produtoService.listarAtivos({
        busca: 'Produto 2',
        limit: 3,
      });
      expect(porNome.total).toBe(6); // Produto 20..25
      expect(porNome.limit).toBe(3);
      expect(porNome.itens).toHaveLength(3);
      expect(porNome.itens.map((p) => p.codigo)).toEqual([
        'COD-20',
        'COD-21',
        'COD-22',
      ]);
    });
  });
});
