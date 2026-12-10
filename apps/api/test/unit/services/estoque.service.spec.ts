import { BadRequestException, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { Test, TestingModule } from '@nestjs/testing';
import { UsuarioAutenticado } from '../../../src/auth/usuario-autenticado';
import {
  MotivoEntradaEstoque,
  MotivoSaidaEstoque,
  StatusNivelEstoque,
  TipoAjusteEstoque,
  TipoMovimentacaoEstoque,
} from '../../../src/models/estoque/estoque.model';
import { SaldoEstoqueResponseDto } from '../../../src/models/estoque/estoque-response.dto';
import { EstoqueFiltroDto } from '../../../src/models/estoque/estoque-filtro.dto';
import { HistoricoMovimentacaoFiltroDto } from '../../../src/models/estoque/historico-movimentacao-filtro.dto';
import { RegistrarAjusteEstoqueDto } from '../../../src/models/estoque/registrar-ajuste.dto';
import { RegistrarEntradaEstoqueDto } from '../../../src/models/estoque/registrar-entrada.dto';
import { RegistrarSaidaEstoqueDto } from '../../../src/models/estoque/registrar-saida.dto';
import { SituacaoProduto } from '../../../src/models/produto/produto.model';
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

describe('EstoqueService (CU04 – Manter Estoque)', () => {
  let estoqueService: EstoqueService;
  let produtoService: ProdutoService;
  let estoqueRepository: EstoqueRepository;

  const usuarioMock: UsuarioAutenticado = {
    id: 'user-estoque-1',
    nome: 'Operador de Estoque',
    email: 'estoque@forros.com',
    funcao: 'Administrador',
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EstoqueService,
        ProdutoService,
        { provide: EstoqueRepository, useClass: FakeEstoqueRepository },
        { provide: ProdutoRepository, useClass: FakeProdutoRepository },
        { provide: OrcamentoRepository, useClass: FakeOrcamentoRepository },
      ],
    }).compile();

    estoqueService = module.get<EstoqueService>(EstoqueService);
    produtoService = module.get<ProdutoService>(ProdutoService);
    estoqueRepository = module.get<EstoqueRepository>(EstoqueRepository);
  });

  it('deve ser instanciado corretamente', () => {
    expect(estoqueService).toBeDefined();
  });

  describe('consultarEstoque (UC01) e alertas do protótipo Figma', () => {
    it('deve exibir produtos com quantidade, unidade, statusEstoque (Sem estoque / Estoque baixo / Em estoque) e totalEstoqueBaixo', async () => {
      const p1 = await produtoService.criar(
        {
          codigo: 'PVC-BR-200',
          nome: 'Forro PVC Branco',
          categoria: 'Forros',
          unidadeMedida: 'un.',
          valorUnitario: 29.9,
        },
        usuarioMock,
      );

      const p2 = await produtoService.criar(
        {
          codigo: 'PER-CT-06',
          nome: 'Perfil Cantoneira',
          categoria: 'Perfis',
          unidadeMedida: 'un.',
          valorUnitario: 18.5,
        },
        usuarioMock,
      );

      // Inicialmente ambos estão com 0 (Sem estoque -> abaixo do nível recomendado)
      const consultaInicial = await estoqueService.consultarEstoque();
      expect(consultaInicial.total).toBe(2);
      expect(consultaInicial.totalEstoqueBaixo).toBe(2);
      expect(consultaInicial.itens[0].statusEstoque).toBe(
        StatusNivelEstoque.SEM_ESTOQUE,
      );

      // Entrada de 184 un. em p1 (Em estoque) e 28 un. em p2 (Estoque baixo, <= 30)
      await estoqueService.registrarEntrada(
        {
          produtoId: p1.id,
          quantidade: 184,
          motivo: MotivoEntradaEstoque.COMPRA,
        },
        usuarioMock,
      );
      await estoqueService.registrarEntrada(
        {
          produtoId: p2.id,
          quantidade: 28,
          motivo: MotivoEntradaEstoque.REPOSICAO,
        },
        usuarioMock,
      );

      const consultaAtualizada = await estoqueService.consultarEstoque();
      expect(consultaAtualizada.totalEstoqueBaixo).toBe(1);

      const itemP1 = consultaAtualizada.itens.find(
        (i) => i.produtoId === p1.id,
      );
      const itemP2 = consultaAtualizada.itens.find(
        (i) => i.produtoId === p2.id,
      );
      expect(itemP1?.statusEstoque).toBe(StatusNivelEstoque.EM_ESTOQUE);
      expect(itemP1?.abaixoNivelRecomendado).toBe(false);
      expect(itemP2?.statusEstoque).toBe(StatusNivelEstoque.ESTOQUE_BAIXO);
      expect(itemP2?.abaixoNivelRecomendado).toBe(true);

      // Filtro do botão "Ver produtos" do banner de alerta (apenasEstoqueBaixo = true)
      const apenasBaixo = await estoqueService.consultarEstoque(
        undefined,
        true,
      );
      expect(apenasBaixo.total).toBe(1);
      expect(apenasBaixo.itens[0].produtoId).toBe(p2.id);

      const buscaInexistente =
        await estoqueService.consultarEstoque('Drywall Verde');
      expect(buscaInexistente.total).toBe(0);
      expect(buscaInexistente.mensagem).toBe('Nenhum produto encontrado');
    });
  });

  describe('registrarEntrada (UC02)', () => {
    it('deve registrar entrada (Compra/Reposição) com código sequencial MOV-001, somar saldo e registrar usuário logado', async () => {
      const produto = await produtoService.criar(
        {
          codigo: 'PVC-01',
          nome: 'Régua de PVC Branco 6m',
          categoria: 'Forro de PVC',
          unidadeMedida: 'barra',
          valorUnitario: 35,
        },
        usuarioMock,
      );

      const mov1 = await estoqueService.registrarEntrada(
        {
          produtoId: produto.id,
          quantidade: 50,
          motivo: MotivoEntradaEstoque.COMPRA,
          observacao: 'NF 1234',
        },
        usuarioMock,
      );

      expect(mov1.codigo).toBe('MOV-001');
      expect(mov1.tipo).toBe(TipoMovimentacaoEstoque.ENTRADA);
      expect(mov1.saldoAnterior).toBe(0);
      expect(mov1.saldoPosterior).toBe(50);
      expect(mov1.usuarioResponsavelId).toBe(usuarioMock.id);
      expect(mov1.usuarioResponsavelNome).toBe(usuarioMock.nome);

      const mov2 = await estoqueService.registrarEntrada(
        {
          produtoId: produto.id,
          quantidade: 25,
          motivo: MotivoEntradaEstoque.REPOSICAO,
        },
        usuarioMock,
      );

      expect(mov2.codigo).toBe('MOV-002');
      expect(mov2.saldoAnterior).toBe(50);
      expect(mov2.saldoPosterior).toBe(75);

      const saldoAtual = await estoqueService.consultarSaldoProduto(produto.id);
      expect(saldoAtual.quantidadeAtual).toBe(75);
    });

    it('deve impedir entrada de estoque para produto inativo (UC02 R4 / CU03 RN04)', async () => {
      const produto = await produtoService.criar(
        {
          codigo: 'INA-01',
          nome: 'Perfil Inativo',
          categoria: 'Perfis e Acabamentos',
          unidadeMedida: 'barra',
          valorUnitario: 20,
        },
        usuarioMock,
      );

      await produtoService.atualizar(
        produto.id,
        { situacao: SituacaoProduto.INATIVO },
        usuarioMock,
      );

      await expect(
        estoqueService.registrarEntrada(
          {
            produtoId: produto.id,
            quantidade: 10,
            motivo: MotivoEntradaEstoque.COMPRA,
          },
          usuarioMock,
        ),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('registrarSaida (UC03)', () => {
    it('deve registrar saída (Uso/Consumo) reduzindo o saldo disponível até zero', async () => {
      const produto = await produtoService.criar(
        {
          codigo: 'DRY-01',
          nome: 'Placa Drywall Standard',
          categoria: 'Placas de Drywall',
          unidadeMedida: 'placa',
          valorUnitario: 65,
        },
        usuarioMock,
      );

      await estoqueService.registrarEntrada(
        {
          produtoId: produto.id,
          quantidade: 30,
          motivo: MotivoEntradaEstoque.COMPRA,
        },
        usuarioMock,
      );

      const saida1 = await estoqueService.registrarSaida(
        {
          produtoId: produto.id,
          quantidade: 12,
          motivo: MotivoSaidaEstoque.USO,
          observacao: 'Obra Cliente A',
        },
        usuarioMock,
      );

      expect(saida1.codigo).toBe('MOV-002');
      expect(saida1.tipo).toBe(TipoMovimentacaoEstoque.SAIDA);
      expect(saida1.saldoAnterior).toBe(30);
      expect(saida1.saldoPosterior).toBe(18);

      // Boundary value: saída igual ao saldo restante (18) deixando saldo = 0
      const saidaTotal = await estoqueService.registrarSaida(
        {
          produtoId: produto.id,
          quantidade: 18,
          motivo: MotivoSaidaEstoque.CONSUMO,
        },
        usuarioMock,
      );

      expect(saidaTotal.saldoPosterior).toBe(0);
    });

    it('deve impedir saída com quantidade superior ao saldo disponível sem deixar estoque negativo (UC03 R4 / FA3)', async () => {
      const produto = await produtoService.criar(
        {
          codigo: 'KIT-01',
          nome: 'Kit de Fixação',
          categoria: 'Parafusos e Fixadores',
          unidadeMedida: 'kit',
          valorUnitario: 100,
        },
        usuarioMock,
      );

      await estoqueService.registrarEntrada(
        {
          produtoId: produto.id,
          quantidade: 5,
          motivo: MotivoEntradaEstoque.COMPRA,
        },
        usuarioMock,
      );

      await expect(
        estoqueService.registrarSaida(
          {
            produtoId: produto.id,
            quantidade: 6,
            motivo: MotivoSaidaEstoque.USO,
          },
          usuarioMock,
        ),
      ).rejects.toThrow(BadRequestException);

      const saldo = await estoqueService.consultarSaldoProduto(produto.id);
      expect(saldo.quantidadeAtual).toBe(5);
    });
  });

  describe('registrarAjuste (UC04) e compatibilidade com rótulos do Figma', () => {
    it('deve registrar ajuste com justificativa obrigatória, observação opcional e vínculo à movimentação de origem', async () => {
      const produto = await produtoService.criar(
        {
          codigo: 'PER-01',
          nome: 'Perfil Metálico 3m',
          categoria: 'Perfis e Acabamentos',
          unidadeMedida: 'barra',
          valorUnitario: 45,
        },
        usuarioMock,
      );

      const entradaOrigem = await estoqueService.registrarEntrada(
        {
          produtoId: produto.id,
          quantidade: 20,
          motivo: MotivoEntradaEstoque.COMPRA,
        },
        usuarioMock,
      );

      const ajusteReducao = await estoqueService.registrarAjuste(
        {
          produtoId: produto.id,
          tipoAjuste: TipoAjusteEstoque.REDUZIR,
          quantidade: 3,
          justificativa: '3 barras vieram amassadas no lote recebido',
          observacao: 'Conferência galpão B',
          movimentacaoOrigemId: entradaOrigem.id,
        },
        usuarioMock,
      );

      expect(ajusteReducao.codigo).toBe('MOV-002');
      expect(ajusteReducao.tipo).toBe(TipoMovimentacaoEstoque.AJUSTE);
      expect(ajusteReducao.tipoAjuste).toBe(TipoAjusteEstoque.REDUZIR);
      expect(ajusteReducao.saldoAnterior).toBe(20);
      expect(ajusteReducao.saldoPosterior).toBe(17);
      expect(ajusteReducao.justificativa).toBe(
        '3 barras vieram amassadas no lote recebido',
      );
      expect(ajusteReducao.observacao).toBe('Conferência galpão B');
      expect(ajusteReducao.movimentacaoOrigemId).toBe(entradaOrigem.id);

      const ajusteAcrescimo = await estoqueService.registrarAjuste(
        {
          produtoId: produto.id,
          tipoAjuste: TipoAjusteEstoque.ACRESCENTAR,
          quantidade: 2,
          justificativa: 'Contagem de inventário encontrou 2 barras extras',
        },
        usuarioMock,
      );

      expect(ajusteAcrescimo.saldoPosterior).toBe(19);
    });

    it('deve aceitar rótulos acentuados do protótipo Figma ("Acréscimo", "Redução", "Reposição") nos DTOs', () => {
      const ajusteAcrescimoDto = plainToInstance(RegistrarAjusteEstoqueDto, {
        produtoId: 'prod-1',
        tipoAjuste: 'Acréscimo',
        quantidade: 5,
        justificativa: 'Ajuste de inventário',
        observacao: 'Observação opcional do modal Figma',
      });
      expect(validateSync(ajusteAcrescimoDto)).toHaveLength(0);
      expect(ajusteAcrescimoDto.tipoAjuste).toBe(TipoAjusteEstoque.ACRESCENTAR);

      const ajusteReducaoDto = plainToInstance(RegistrarAjusteEstoqueDto, {
        produtoId: 'prod-1',
        tipoAjuste: 'Redução',
        quantidade: 2,
        justificativa: 'Avaria no transporte',
      });
      expect(validateSync(ajusteReducaoDto)).toHaveLength(0);
      expect(ajusteReducaoDto.tipoAjuste).toBe(TipoAjusteEstoque.REDUZIR);

      const entradaReposicaoDto = plainToInstance(RegistrarEntradaEstoqueDto, {
        produtoId: 'prod-1',
        motivo: 'Reposição',
        quantidade: 10,
      });
      expect(validateSync(entradaReposicaoDto)).toHaveLength(0);
      expect(entradaReposicaoDto.motivo).toBe(MotivoEntradaEstoque.REPOSICAO);
    });

    it('deve rejeitar ajuste sem justificativa ou com redução superior ao saldo disponível (UC04 R3 / R4)', async () => {
      const produto = await produtoService.criar(
        {
          codigo: 'PER-02',
          nome: 'Cantoneira PVC',
          categoria: 'Perfis e Acabamentos',
          unidadeMedida: 'barra',
          valorUnitario: 25,
        },
        usuarioMock,
      );

      await estoqueService.registrarEntrada(
        {
          produtoId: produto.id,
          quantidade: 4,
          motivo: MotivoEntradaEstoque.REPOSICAO,
        },
        usuarioMock,
      );

      await expect(
        estoqueService.registrarAjuste(
          {
            produtoId: produto.id,
            tipoAjuste: TipoAjusteEstoque.ACRESCENTAR,
            quantidade: 1,
            justificativa: '   ',
          },
          usuarioMock,
        ),
      ).rejects.toThrow(BadRequestException);

      await expect(
        estoqueService.registrarAjuste(
          {
            produtoId: produto.id,
            tipoAjuste: TipoAjusteEstoque.REDUZIR,
            quantidade: 5,
            justificativa: 'Baixa por perda',
          },
          usuarioMock,
        ),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('consultarHistorico (UC05)', () => {
    it('deve listar movimentações da mais recente para a mais antiga e permitir filtros por produto, tipo e período', async () => {
      const p1 = await produtoService.criar(
        {
          codigo: 'P-01',
          nome: 'Produto Alfa',
          categoria: 'Forro de PVC',
          unidadeMedida: 'barra',
          valorUnitario: 30,
        },
        usuarioMock,
      );

      const p2 = await produtoService.criar(
        {
          codigo: 'P-02',
          nome: 'Produto Beta',
          categoria: 'Acessórios',
          unidadeMedida: 'unidade',
          valorUnitario: 15,
        },
        usuarioMock,
      );

      await estoqueService.registrarEntrada(
        {
          produtoId: p1.id,
          quantidade: 20,
          motivo: MotivoEntradaEstoque.COMPRA,
          data: '2026-11-10T10:00:00.000Z',
        },
        usuarioMock,
      );

      await estoqueService.registrarSaida(
        {
          produtoId: p1.id,
          quantidade: 5,
          motivo: MotivoSaidaEstoque.USO,
          data: '2026-11-15T14:00:00.000Z',
        },
        usuarioMock,
      );

      await estoqueService.registrarEntrada(
        {
          produtoId: p2.id,
          quantidade: 10,
          motivo: MotivoEntradaEstoque.REPOSICAO,
          data: '2026-11-20T09:00:00.000Z',
        },
        usuarioMock,
      );

      const historicoCompleto = await estoqueService.consultarHistorico();
      expect(historicoCompleto.total).toBe(3);
      expect(historicoCompleto.movimentacoes[0].produtoId).toBe(p2.id);
      expect(historicoCompleto.movimentacoes[0].codigo).toBe('MOV-003');
      expect(historicoCompleto.movimentacoes[1].tipo).toBe(
        TipoMovimentacaoEstoque.SAIDA,
      );
      expect(historicoCompleto.movimentacoes[2].tipo).toBe(
        TipoMovimentacaoEstoque.ENTRADA,
      );

      const historicoP1 = await estoqueService.consultarHistorico({
        produtoId: p1.id,
      });
      expect(historicoP1.total).toBe(2);

      const apenasSaidas = await estoqueService.consultarHistorico({
        tipo: TipoMovimentacaoEstoque.SAIDA,
      });
      expect(apenasSaidas.total).toBe(1);

      const semResultados = await estoqueService.consultarHistorico({
        tipo: TipoMovimentacaoEstoque.AJUSTE,
      });
      expect(semResultados.total).toBe(0);
      expect(semResultados.mensagem).toBe('Nenhuma movimentação encontrada');
    });

    it('deve lançar NotFoundException ao tentar movimentar produto inexistente', async () => {
      await expect(
        estoqueService.registrarEntrada(
          {
            produtoId: 'prod-inexistente',
            quantidade: 10,
            motivo: MotivoEntradaEstoque.COMPRA,
          },
          usuarioMock,
        ),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('Alertas por limiteMinimoEstoque e produtos inativos', () => {
    it('deve calcular statusEstoque conforme limiteMinimoEstoque customizado (10 -> Estoque baixo, 11 -> Em estoque, 0 -> Sem estoque)', async () => {
      const produto = await produtoService.criar(
        {
          codigo: 'LIM-10',
          nome: 'Produto Limite 10',
          categoria: 'Forro de PVC',
          unidadeMedida: 'barra',
          valorUnitario: 30,
          limiteMinimoEstoque: 10,
        },
        usuarioMock,
      );

      const saldoZero = await estoqueService.consultarSaldoProduto(produto.id);
      expect(saldoZero.limiteMinimoEstoque).toBe(10);
      expect(saldoZero.statusEstoque).toBe(StatusNivelEstoque.SEM_ESTOQUE);
      expect(saldoZero.abaixoNivelRecomendado).toBe(true);

      await estoqueService.registrarEntrada(
        {
          produtoId: produto.id,
          quantidade: 10,
          motivo: MotivoEntradaEstoque.COMPRA,
        },
        usuarioMock,
      );

      const saldoNoLimite = await estoqueService.consultarSaldoProduto(
        produto.id,
      );
      expect(saldoNoLimite.statusEstoque).toBe(
        StatusNivelEstoque.ESTOQUE_BAIXO,
      );
      expect(saldoNoLimite.abaixoNivelRecomendado).toBe(true);

      const consultaNoLimite = await estoqueService.consultarEstoque();
      expect(consultaNoLimite.totalEstoqueBaixo).toBe(1);
      expect(consultaNoLimite.itens[0].limiteMinimoEstoque).toBe(10);

      await estoqueService.registrarEntrada(
        {
          produtoId: produto.id,
          quantidade: 1,
          motivo: MotivoEntradaEstoque.REPOSICAO,
        },
        usuarioMock,
      );

      const saldoAcima = await estoqueService.consultarSaldoProduto(produto.id);
      expect(saldoAcima.statusEstoque).toBe(StatusNivelEstoque.EM_ESTOQUE);
      expect(saldoAcima.abaixoNivelRecomendado).toBe(false);

      const consultaAcima = await estoqueService.consultarEstoque();
      expect(consultaAcima.totalEstoqueBaixo).toBe(0);
    });

    it('deve tratar limiteMinimoEstoque = 0 sem cair no padrão 30 (Review Focus #3)', async () => {
      expect(SaldoEstoqueResponseDto.calcularStatusEstoque(1, 0)).toBe(
        StatusNivelEstoque.EM_ESTOQUE,
      );
      expect(SaldoEstoqueResponseDto.calcularStatusEstoque(0, 0)).toBe(
        StatusNivelEstoque.SEM_ESTOQUE,
      );

      const produto = await produtoService.criar(
        {
          codigo: 'LIM-ZERO',
          nome: 'Produto Limite Zero',
          categoria: 'Acessórios',
          unidadeMedida: 'un.',
          valorUnitario: 12,
          limiteMinimoEstoque: 0,
        },
        usuarioMock,
      );

      const consultaZero = await estoqueService.consultarEstoque();
      expect(consultaZero.totalEstoqueBaixo).toBe(1);
      expect(consultaZero.itens[0].statusEstoque).toBe(
        StatusNivelEstoque.SEM_ESTOQUE,
      );
      expect(consultaZero.itens[0].abaixoNivelRecomendado).toBe(true);
      expect(consultaZero.itens[0].limiteMinimoEstoque).toBe(0);

      await estoqueService.registrarEntrada(
        {
          produtoId: produto.id,
          quantidade: 1,
          motivo: MotivoEntradaEstoque.COMPRA,
        },
        usuarioMock,
      );

      const consultaComUm = await estoqueService.consultarEstoque();
      expect(consultaComUm.totalEstoqueBaixo).toBe(0);
      expect(consultaComUm.itens[0].statusEstoque).toBe(
        StatusNivelEstoque.EM_ESTOQUE,
      );
      expect(consultaComUm.itens[0].abaixoNivelRecomendado).toBe(false);
    });

    it('deve excluir produto inativo de totalEstoqueBaixo, mantendo-o visível em consultarEstoque e listarOpcoesProdutos', async () => {
      const ativo = await produtoService.criar(
        {
          codigo: 'AT-01',
          nome: 'Produto Ativo Normal',
          categoria: 'Forro de PVC',
          unidadeMedida: 'barra',
          valorUnitario: 40,
          limiteMinimoEstoque: 10,
        },
        usuarioMock,
      );
      await estoqueService.registrarEntrada(
        {
          produtoId: ativo.id,
          quantidade: 25,
          motivo: MotivoEntradaEstoque.COMPRA,
        },
        usuarioMock,
      );

      const inativo = await produtoService.criar(
        {
          codigo: 'IN-01',
          nome: 'Produto Inativo Zerado',
          categoria: 'Forro de PVC',
          unidadeMedida: 'barra',
          valorUnitario: 40,
        },
        usuarioMock,
      );
      await produtoService.atualizar(
        inativo.id,
        { situacao: SituacaoProduto.INATIVO },
        usuarioMock,
      );

      const estoque = await estoqueService.consultarEstoque();
      expect(estoque.total).toBe(2);
      expect(estoque.totalEstoqueBaixo).toBe(0);

      const opcoes = await estoqueService.listarOpcoesProdutos();
      expect(opcoes.itens).toHaveLength(2);
      expect(opcoes.total).toBe(2);
      expect(opcoes.limit).toBe(20);
      const opcaoInativo = opcoes.itens.find((o) => o.produtoId === inativo.id);
      expect(opcaoInativo).toEqual({
        produtoId: inativo.id,
        codigo: 'IN-01',
        nome: 'Produto Inativo Zerado',
        unidadeMedida: 'barra',
        situacao: SituacaoProduto.INATIVO,
        quantidadeAtual: 0,
      });
    });
  });

  describe('Controle de lotes no estoque', () => {
    it('deve manter múltiplos lotes por produto, consolidar saldo total e registrar saldo do lote nas movimentações', async () => {
      const produto = await produtoService.criar(
        {
          codigo: 'LOT-01',
          nome: 'Forro PVC Lotes',
          categoria: 'Forro de PVC',
          unidadeMedida: 'barra',
          valorUnitario: 45,
        },
        usuarioMock,
      );

      const entA = await estoqueService.registrarEntrada(
        {
          produtoId: produto.id,
          quantidade: 10,
          motivo: MotivoEntradaEstoque.COMPRA,
          lote: '  LOTE-A  ',
        },
        usuarioMock,
      );
      expect(entA.lote).toBe('LOTE-A');
      expect(entA.saldoAnterior).toBe(0);
      expect(entA.saldoPosterior).toBe(10);
      expect(entA.saldoLoteAnterior).toBe(0);
      expect(entA.saldoLotePosterior).toBe(10);

      const entB = await estoqueService.registrarEntrada(
        {
          produtoId: produto.id,
          quantidade: 20,
          motivo: MotivoEntradaEstoque.REPOSICAO,
          lote: 'LOTE-B',
        },
        usuarioMock,
      );
      expect(entB.lote).toBe('LOTE-B');
      expect(entB.saldoAnterior).toBe(10);
      expect(entB.saldoPosterior).toBe(30);
      expect(entB.saldoLoteAnterior).toBe(0);
      expect(entB.saldoLotePosterior).toBe(20);

      const saldoAntesSaida = await estoqueService.consultarSaldoProduto(
        produto.id,
      );
      expect(saldoAntesSaida.quantidadeAtual).toBe(30);
      expect(saldoAntesSaida.lotes).toHaveLength(2);
      expect(saldoAntesSaida.lotes[0]).toEqual(
        expect.objectContaining({ lote: 'LOTE-A', quantidadeAtual: 10 }),
      );
      expect(saldoAntesSaida.lotes[1]).toEqual(
        expect.objectContaining({ lote: 'LOTE-B', quantidadeAtual: 20 }),
      );

      const listagemAntesSaida = await estoqueService.consultarEstoque();
      expect(listagemAntesSaida.itens[0].lotes).toEqual([
        expect.objectContaining({ lote: 'LOTE-A', quantidadeAtual: 10 }),
        expect.objectContaining({ lote: 'LOTE-B', quantidadeAtual: 20 }),
      ]);

      const saidaA = await estoqueService.registrarSaida(
        {
          produtoId: produto.id,
          quantidade: 5,
          motivo: MotivoSaidaEstoque.USO,
          lote: 'LOTE-A',
        },
        usuarioMock,
      );
      expect(saidaA.lote).toBe('LOTE-A');
      expect(saidaA.saldoAnterior).toBe(30);
      expect(saidaA.saldoPosterior).toBe(25);
      expect(saidaA.saldoLoteAnterior).toBe(10);
      expect(saidaA.saldoLotePosterior).toBe(5);

      const saldoAposSaida = await estoqueService.consultarSaldoProduto(
        produto.id,
      );
      expect(saldoAposSaida.quantidadeAtual).toBe(25);
      expect(saldoAposSaida.lotes).toEqual([
        expect.objectContaining({ lote: 'LOTE-A', quantidadeAtual: 5 }),
        expect.objectContaining({ lote: 'LOTE-B', quantidadeAtual: 20 }),
      ]);
    });

    it('deve bloquear saída ou redução acima do saldo do lote mesmo com saldo total suficiente (Review Focus #1)', async () => {
      const produto = await produtoService.criar(
        {
          codigo: 'LOT-NEG',
          nome: 'Forro Bloqueio Lote',
          categoria: 'Forro de PVC',
          unidadeMedida: 'barra',
          valorUnitario: 50,
        },
        usuarioMock,
      );

      await estoqueService.registrarEntrada(
        {
          produtoId: produto.id,
          quantidade: 10,
          motivo: MotivoEntradaEstoque.COMPRA,
          lote: 'LOTE-A',
        },
        usuarioMock,
      );
      await estoqueService.registrarEntrada(
        {
          produtoId: produto.id,
          quantidade: 20,
          motivo: MotivoEntradaEstoque.COMPRA,
          lote: 'LOTE-B',
        },
        usuarioMock,
      );

      let erroSaida: unknown;
      try {
        await estoqueService.registrarSaida(
          {
            produtoId: produto.id,
            quantidade: 15,
            motivo: MotivoSaidaEstoque.USO,
            lote: 'LOTE-A',
          },
          usuarioMock,
        );
      } catch (err) {
        erroSaida = err;
      }

      expect(erroSaida).toBeInstanceOf(BadRequestException);
      expect((erroSaida as BadRequestException).getResponse()).toEqual(
        expect.objectContaining({
          campo: 'quantidade',
          saldoDisponivel: 10,
        }),
      );

      let erroAjuste: unknown;
      try {
        await estoqueService.registrarAjuste(
          {
            produtoId: produto.id,
            tipoAjuste: TipoAjusteEstoque.REDUZIR,
            quantidade: 15,
            justificativa: 'Tentativa de redução acima do lote A',
            lote: 'LOTE-A',
          },
          usuarioMock,
        );
      } catch (err) {
        erroAjuste = err;
      }

      expect(erroAjuste).toBeInstanceOf(BadRequestException);
      expect((erroAjuste as BadRequestException).getResponse()).toEqual(
        expect.objectContaining({
          campo: 'quantidade',
          saldoDisponivel: 10,
        }),
      );

      const saldo = await estoqueService.consultarSaldoProduto(produto.id);
      expect(saldo.quantidadeAtual).toBe(30);
      expect(saldo.lotes).toEqual([
        expect.objectContaining({ lote: 'LOTE-A', quantidadeAtual: 10 }),
        expect.objectContaining({ lote: 'LOTE-B', quantidadeAtual: 20 }),
      ]);
    });

    it('deve preservar continuidade de saldo legado sem lote ao consultar, dar entrada em novo lote e dar saída sem lote (Review Focus #2)', async () => {
      const produto = await produtoService.criar(
        {
          codigo: 'LEG-01',
          nome: 'Produto Saldo Legado',
          categoria: 'Forro de PVC',
          unidadeMedida: 'barra',
          valorUnitario: 35,
        },
        usuarioMock,
      );

      // Simula saldo legado pré-existente em item_estoque sem linhas em item_estoque_lote
      await estoqueRepository.atualizarSaldo(produto.id, 25);

      const saldoInicial = await estoqueService.consultarSaldoProduto(
        produto.id,
      );
      expect(saldoInicial.quantidadeAtual).toBe(25);
      expect(saldoInicial.lotes).toEqual([
        expect.objectContaining({ lote: null, quantidadeAtual: 25 }),
      ]);

      await estoqueService.registrarEntrada(
        {
          produtoId: produto.id,
          quantidade: 10,
          motivo: MotivoEntradaEstoque.COMPRA,
          lote: 'LOTE-A',
        },
        usuarioMock,
      );

      const saldoComNovoLote = await estoqueService.consultarSaldoProduto(
        produto.id,
      );
      expect(saldoComNovoLote.quantidadeAtual).toBe(35);
      expect(saldoComNovoLote.lotes).toEqual([
        expect.objectContaining({ lote: 'LOTE-A', quantidadeAtual: 10 }),
        expect.objectContaining({ lote: null, quantidadeAtual: 25 }),
      ]);

      const saidaLegado = await estoqueService.registrarSaida(
        {
          produtoId: produto.id,
          quantidade: 10,
          motivo: MotivoSaidaEstoque.CONSUMO,
        },
        usuarioMock,
      );
      expect(saidaLegado.lote).toBeNull();
      expect(saidaLegado.saldoAnterior).toBe(35);
      expect(saidaLegado.saldoPosterior).toBe(25);
      expect(saidaLegado.saldoLoteAnterior).toBe(25);
      expect(saidaLegado.saldoLotePosterior).toBe(15);

      const saldoFinal = await estoqueService.consultarSaldoProduto(produto.id);
      expect(saldoFinal.quantidadeAtual).toBe(25);
      expect(saldoFinal.lotes).toEqual([
        expect.objectContaining({ lote: 'LOTE-A', quantidadeAtual: 10 }),
        expect.objectContaining({ lote: null, quantidadeAtual: 15 }),
      ]);

      // Produto legado com saída direta sem entrada prévia e bloqueio em lote nomeado inexistente
      const produtoLegadoDireto = await produtoService.criar(
        {
          codigo: 'LEG-02',
          nome: 'Produto Saldo Legado Direto',
          categoria: 'Forro de PVC',
          unidadeMedida: 'barra',
          valorUnitario: 35,
        },
        usuarioMock,
      );
      await estoqueRepository.atualizarSaldo(produtoLegadoDireto.id, 25);

      await expect(
        estoqueService.registrarSaida(
          {
            produtoId: produtoLegadoDireto.id,
            quantidade: 5,
            motivo: MotivoSaidaEstoque.USO,
            lote: 'LOTE-INEXISTENTE',
          },
          usuarioMock,
        ),
      ).rejects.toThrow(BadRequestException);

      const saidaDiretaLegado = await estoqueService.registrarSaida(
        {
          produtoId: produtoLegadoDireto.id,
          quantidade: 10,
          motivo: MotivoSaidaEstoque.USO,
        },
        usuarioMock,
      );
      expect(saidaDiretaLegado.lote).toBeNull();
      expect(saidaDiretaLegado.saldoLoteAnterior).toBe(25);
      expect(saidaDiretaLegado.saldoLotePosterior).toBe(15);
      expect(saidaDiretaLegado.saldoAnterior).toBe(25);
      expect(saidaDiretaLegado.saldoPosterior).toBe(15);
    });

    it('deve herdar lote da movimentação de origem no ajuste quando lote for omitido', async () => {
      const produto = await produtoService.criar(
        {
          codigo: 'LOT-ORI',
          nome: 'Produto Origem Lote',
          categoria: 'Perfis',
          unidadeMedida: 'barra',
          valorUnitario: 25,
        },
        usuarioMock,
      );

      const entradaOrigem = await estoqueService.registrarEntrada(
        {
          produtoId: produto.id,
          quantidade: 20,
          motivo: MotivoEntradaEstoque.COMPRA,
          lote: 'LOTE-ORIGEM',
        },
        usuarioMock,
      );

      const ajusteHerdado = await estoqueService.registrarAjuste(
        {
          produtoId: produto.id,
          tipoAjuste: TipoAjusteEstoque.REDUZIR,
          quantidade: 4,
          justificativa: 'Divergência de contagem no lote original',
          movimentacaoOrigemId: entradaOrigem.id,
        },
        usuarioMock,
      );

      expect(ajusteHerdado.lote).toBe('LOTE-ORIGEM');
      expect(ajusteHerdado.saldoAnterior).toBe(20);
      expect(ajusteHerdado.saldoPosterior).toBe(16);
      expect(ajusteHerdado.saldoLoteAnterior).toBe(20);
      expect(ajusteHerdado.saldoLotePosterior).toBe(16);
    });

    it('deve ocultar lote zerado em lotes[] mantendo o histórico de movimentações', async () => {
      const produto = await produtoService.criar(
        {
          codigo: 'LOT-ZERO',
          nome: 'Produto Lote Zerado',
          categoria: 'Forro de PVC',
          unidadeMedida: 'barra',
          valorUnitario: 32,
        },
        usuarioMock,
      );

      await estoqueService.registrarEntrada(
        {
          produtoId: produto.id,
          quantidade: 10,
          motivo: MotivoEntradaEstoque.COMPRA,
          lote: 'LOTE-A',
        },
        usuarioMock,
      );
      await estoqueService.registrarEntrada(
        {
          produtoId: produto.id,
          quantidade: 20,
          motivo: MotivoEntradaEstoque.COMPRA,
          lote: 'LOTE-B',
        },
        usuarioMock,
      );

      const saidaTotalLoteA = await estoqueService.registrarSaida(
        {
          produtoId: produto.id,
          quantidade: 10,
          motivo: MotivoSaidaEstoque.USO,
          lote: 'LOTE-A',
        },
        usuarioMock,
      );
      expect(saidaTotalLoteA.saldoLotePosterior).toBe(0);

      const saldo = await estoqueService.consultarSaldoProduto(produto.id);
      expect(saldo.quantidadeAtual).toBe(20);
      expect(saldo.lotes).toEqual([
        expect.objectContaining({ lote: 'LOTE-B', quantidadeAtual: 20 }),
      ]);

      const histLoteA = await estoqueService.consultarHistorico({
        lote: 'LOTE-A',
      });
      expect(histLoteA.total).toBe(2);
    });
  });

  describe('Paginação em consultarEstoque e consultarHistorico + validação de DTOs', () => {
    it('deve paginar estoque e histórico (page 2, limit 5), preservar totalEstoqueBaixo global e filtrar histórico por lote case-insensitive', async () => {
      const produtosCriados: string[] = [];
      for (let i = 1; i <= 12; i++) {
        const codigo = `PAG-${String(i).padStart(2, '0')}`;
        const nome = `Item Estoque ${String(i).padStart(2, '0')}`;
        const p = await produtoService.criar(
          {
            codigo,
            nome,
            categoria: 'Forro de PVC',
            unidadeMedida: 'barra',
            valorUnitario: 30,
            limiteMinimoEstoque: 30,
          },
          usuarioMock,
        );
        produtosCriados.push(p.id);

        // 3 primeiros produtos ficam abaixo do limite (<= 30); os demais acima (> 30)
        const quantidade = i <= 3 ? 10 : 50;
        const lote = i % 2 === 0 ? 'LOTE-B' : 'LOTE-A';
        await estoqueService.registrarEntrada(
          {
            produtoId: p.id,
            quantidade,
            motivo: MotivoEntradaEstoque.COMPRA,
            lote,
            data: new Date(Date.UTC(2026, 10, i, 12, 0, 0)).toISOString(),
          },
          usuarioMock,
        );
      }

      const pagina2Estoque = await estoqueService.consultarEstoque({
        page: 2,
        limit: 5,
      });
      expect(pagina2Estoque.total).toBe(12);
      expect(pagina2Estoque.page).toBe(2);
      expect(pagina2Estoque.limit).toBe(5);
      expect(pagina2Estoque.totalPages).toBe(3);
      expect(pagina2Estoque.totalEstoqueBaixo).toBe(3);
      expect(pagina2Estoque.itens).toHaveLength(5);
      expect(pagina2Estoque.itens.map((i) => i.nome)).toEqual([
        'Item Estoque 06',
        'Item Estoque 07',
        'Item Estoque 08',
        'Item Estoque 09',
        'Item Estoque 10',
      ]);

      const buscaFiltrada = await estoqueService.consultarEstoque({
        nome: 'Item Estoque 12',
        page: 1,
        limit: 5,
      });
      expect(buscaFiltrada.total).toBe(1);
      expect(buscaFiltrada.totalEstoqueBaixo).toBe(3);
      expect(buscaFiltrada.itens).toHaveLength(1);

      const estoqueForaIntervalo = await estoqueService.consultarEstoque({
        page: 99,
        limit: 5,
      });
      expect(estoqueForaIntervalo.itens).toEqual([]);
      expect(estoqueForaIntervalo.total).toBe(12);
      expect(estoqueForaIntervalo.page).toBe(99);
      expect(estoqueForaIntervalo.totalPages).toBe(3);
      expect(estoqueForaIntervalo.mensagem).toBeUndefined();

      const pagina2Hist = await estoqueService.consultarHistorico({
        page: 2,
        limit: 5,
      });
      expect(pagina2Hist.total).toBe(12);
      expect(pagina2Hist.page).toBe(2);
      expect(pagina2Hist.limit).toBe(5);
      expect(pagina2Hist.totalPages).toBe(3);
      expect(pagina2Hist.movimentacoes).toHaveLength(5);

      const histForaIntervalo = await estoqueService.consultarHistorico({
        page: 99,
        limit: 5,
      });
      expect(histForaIntervalo.movimentacoes).toEqual([]);
      expect(histForaIntervalo.total).toBe(12);
      expect(histForaIntervalo.page).toBe(99);
      expect(histForaIntervalo.totalPages).toBe(3);
      expect(histForaIntervalo.mensagem).toBeUndefined();

      const histLoteA = await estoqueService.consultarHistorico({
        lote: 'lote-a',
      });
      expect(histLoteA.total).toBe(6);
      expect(histLoteA.movimentacoes.every((m) => m.lote === 'LOTE-A')).toBe(
        true,
      );
    });

    it('deve validar query params e campos de lote nos DTOs sob whitelist/forbidNonWhitelisted (Review Focus #4)', () => {
      const filtroValido = plainToInstance(EstoqueFiltroDto, {
        nome: 'PVC',
        estoqueBaixo: 'true',
        page: '2',
        limit: '10',
      });
      expect(
        validateSync(filtroValido, {
          whitelist: true,
          forbidNonWhitelisted: true,
        }),
      ).toHaveLength(0);
      expect(filtroValido.page).toBe(2);
      expect(filtroValido.limit).toBe(10);

      const filtroInvalido = plainToInstance(EstoqueFiltroDto, {
        page: '0',
        limit: '101',
        estoqueBaixo: 'sim',
      });
      expect(validateSync(filtroInvalido).length).toBeGreaterThanOrEqual(3);

      const histValido = plainToInstance(HistoricoMovimentacaoFiltroDto, {
        lote: 'LOTE-A',
        page: '2',
        limit: '5',
      });
      expect(
        validateSync(histValido, {
          whitelist: true,
          forbidNonWhitelisted: true,
        }),
      ).toHaveLength(0);

      const histInvalido = plainToInstance(HistoricoMovimentacaoFiltroDto, {
        page: 0,
        limit: 101,
      });
      expect(validateSync(histInvalido).length).toBeGreaterThanOrEqual(2);

      const entradaValida = plainToInstance(RegistrarEntradaEstoqueDto, {
        produtoId: 'prod-1',
        quantidade: 5,
        motivo: MotivoEntradaEstoque.COMPRA,
        lote: 'LOTE-2026-01',
      });
      expect(
        validateSync(entradaValida, {
          whitelist: true,
          forbidNonWhitelisted: true,
        }),
      ).toHaveLength(0);

      const saidaInvalida = plainToInstance(RegistrarSaidaEstoqueDto, {
        produtoId: 'prod-1',
        quantidade: 5,
        motivo: MotivoSaidaEstoque.USO,
        lote: 'L'.repeat(61),
      });
      expect(validateSync(saidaInvalida).length).toBeGreaterThan(0);

      const ajusteInvalido = plainToInstance(RegistrarAjusteEstoqueDto, {
        produtoId: 'prod-1',
        tipoAjuste: TipoAjusteEstoque.ACRESCENTAR,
        quantidade: 5,
        justificativa: 'Conferência',
        lote: 'L'.repeat(61),
      });
      expect(validateSync(ajusteInvalido).length).toBeGreaterThan(0);
    });
  });

  describe('listarOpcoesProdutos (seletor)', () => {
    it('deve manter ativos e inativos, filtrar por nome ou codigo, ordenar por nome ASC e id ASC, aplicar limit e retornar total real com quantidadeAtual', async () => {
      const pZ = await produtoService.criar(
        {
          codigo: 'ZIN-99',
          nome: 'Zinco Perfilado',
          categoria: 'Perfis e Acabamentos',
          unidadeMedida: 'barra',
          valorUnitario: 40,
        },
        usuarioMock,
      );
      const pA = await produtoService.criar(
        {
          codigo: 'PVC-A01',
          nome: 'Acoplador PVC Branco',
          categoria: 'Perfis e Acabamentos',
          unidadeMedida: 'unidade',
          valorUnitario: 12,
        },
        usuarioMock,
      );
      const pB = await produtoService.criar(
        {
          codigo: 'PVC-B02',
          nome: 'Borda PVC Inativa',
          categoria: 'Perfis e Acabamentos',
          unidadeMedida: 'barra',
          valorUnitario: 18,
        },
        usuarioMock,
      );
      await produtoService.atualizar(
        pB.id,
        { situacao: SituacaoProduto.INATIVO },
        usuarioMock,
      );
      const pC = await produtoService.criar(
        {
          codigo: 'DRY-C03',
          nome: 'Chapa Drywall PVC Extra',
          categoria: 'Drywall',
          unidadeMedida: 'chapa',
          valorUnitario: 55,
        },
        usuarioMock,
      );

      await estoqueService.registrarEntrada(
        {
          produtoId: pA.id,
          quantidade: 18,
          motivo: MotivoEntradaEstoque.COMPRA,
        },
        usuarioMock,
      );
      await estoqueService.registrarEntrada(
        {
          produtoId: pC.id,
          quantidade: 7,
          motivo: MotivoEntradaEstoque.COMPRA,
        },
        usuarioMock,
      );

      // Busca por nome/codigo que atinge 3 produtos (2 ativos + 1 inativo), limit 2
      const filtrado = await estoqueService.listarOpcoesProdutos({
        busca: 'pvc',
        limit: 2,
      });
      expect(filtrado.total).toBe(3);
      expect(filtrado.limit).toBe(2);
      expect(filtrado.itens).toHaveLength(2);
      expect(filtrado.itens.map((o) => o.produtoId)).toEqual([pA.id, pB.id]);
      expect(filtrado.itens[0].quantidadeAtual).toBe(18);
      expect(filtrado.itens[1].situacao).toBe(SituacaoProduto.INATIVO);
      expect(filtrado.itens[1].quantidadeAtual).toBe(0);

      // Busca específica por código
      const porCodigo = await estoqueService.listarOpcoesProdutos({
        busca: 'ZIN-99',
      });
      expect(porCodigo.total).toBe(1);
      expect(porCodigo.limit).toBe(20);
      expect(porCodigo.itens.map((o) => o.produtoId)).toEqual([pZ.id]);
    });

    it('deve aplicar limite padrão de 20 quando houver mais de 20 produtos', async () => {
      for (let i = 23; i >= 1; i--) {
        const s = String(i).padStart(2, '0');
        await produtoService.criar(
          {
            codigo: `OP-${s}`,
            nome: `Opcao ${s}`,
            categoria: 'Forro de PVC',
            unidadeMedida: 'barra',
            valorUnitario: 25,
          },
          usuarioMock,
        );
      }

      const resultado = await estoqueService.listarOpcoesProdutos();
      expect(resultado.total).toBe(23);
      expect(resultado.limit).toBe(20);
      expect(resultado.itens).toHaveLength(20);
      expect(resultado.itens[0].codigo).toBe('OP-01');
      expect(resultado.itens[19].codigo).toBe('OP-20');
    });
  });
});
