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
import { RegistrarAjusteEstoqueDto } from '../../../src/models/estoque/registrar-ajuste.dto';
import { RegistrarEntradaEstoqueDto } from '../../../src/models/estoque/registrar-entrada.dto';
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
});
