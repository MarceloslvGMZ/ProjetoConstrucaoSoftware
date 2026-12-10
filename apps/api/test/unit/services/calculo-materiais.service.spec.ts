import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { UsuarioAutenticado } from '../../../src/auth/usuario-autenticado';
import { CalcularManualDto } from '../../../src/models/calculo-materiais/calcular-manual.dto';
import { InterpretarIaDto } from '../../../src/models/calculo-materiais/interpretar-ia.dto';
import { RecalcularDto } from '../../../src/models/calculo-materiais/recalcular.dto';
import { CalculoMateriaisRepository } from '../../../src/repositories/calculo-materiais.repository';
import { EstoqueRepository } from '../../../src/repositories/estoque.repository';
import { OrcamentoRepository } from '../../../src/repositories/orcamento.repository';
import { ProdutoRepository } from '../../../src/repositories/produto.repository';
import {
  CalculoMateriaisService,
  VALOR_INSTALACAO_POR_M2,
} from '../../../src/services/calculo-materiais.service';
import {
  CalculoMateriais,
  ComodoIdentificado,
  ItemMaterialCalculado,
  OrigemCalculoMateriais,
} from '../../../src/models/calculo-materiais/calculo-materiais.model';
import { PapelCalculoMaterial } from '../../../src/models/produto/produto.model';
import { IaMedidasService } from '../../../src/services/ia-medidas.service';
import {
  FakeCalculoMateriaisRepository,
  FakeEstoqueRepository,
  FakeOrcamentoRepository,
  FakeProdutoRepository,
} from '../../helpers/fake-repositories';

describe('CalculoMateriaisService (CU05 – Cálculo de Materiais)', () => {
  let service: CalculoMateriaisService;
  let calculoRepository: CalculoMateriaisRepository;
  let iaMedidas: { interpretar: jest.Mock };

  const usuarioMock: UsuarioAutenticado = {
    id: 'user-vendas-1',
    nome: 'Vendedor Teste',
    email: 'vendas@forros.com',
    funcao: 'Vendas',
  };

  beforeEach(async () => {
    iaMedidas = {
      interpretar: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CalculoMateriaisService,
        {
          provide: CalculoMateriaisRepository,
          useClass: FakeCalculoMateriaisRepository,
        },
        { provide: ProdutoRepository, useClass: FakeProdutoRepository },
        { provide: EstoqueRepository, useClass: FakeEstoqueRepository },
        { provide: OrcamentoRepository, useClass: FakeOrcamentoRepository },
        { provide: IaMedidasService, useValue: iaMedidas },
      ],
    }).compile();

    service = module.get<CalculoMateriaisService>(CalculoMateriaisService);
    calculoRepository = module.get<CalculoMateriaisRepository>(
      CalculoMateriaisRepository,
    );
    await service.onModuleInit();
  });

  it('deve ser instanciado e semear catálogo base', async () => {
    expect(service).toBeDefined();
    const opcoes = await service.obterOpcoes();
    expect(opcoes.tiposAcabamento).toEqual(
      expect.arrayContaining(['PVC Branco', 'PVC Amadeirado']),
    );
    expect(opcoes.valorInstalacaoPorM2).toBe(VALOR_INSTALACAO_POR_M2);
  });

  describe('calcularManual', () => {
    it('deve calcular área, materiais e valor estimado (fluxo principal)', async () => {
      const resultado = await service.calcularManual(
        {
          larguraM: 4,
          comprimentoM: 5,
          tipoAcabamento: 'PVC Branco',
          margemPerdaPercentual: 10,
          nomeAmbiente: 'Sala',
        },
        usuarioMock,
      );

      expect(resultado.areaTotalM2).toBe(20);
      expect(resultado.quantidadeComodos).toBe(1);
      expect(resultado.comodos[0].nome).toBe('Sala');
      expect(resultado.itens.length).toBe(4);
      expect(resultado.valorMateriais).toBeGreaterThan(0);
      expect(resultado.valorInstalacaoEstimada).toBe(
        20 * VALOR_INSTALACAO_POR_M2,
      );
      expect(resultado.valorEstimadoTotal).toBe(
        resultado.valorMateriais + resultado.valorInstalacaoEstimada,
      );
      expect(resultado.tipoServico).toBe('Forro de PVC Branco');
      expect(resultado.origem).toBe('MANUAL');

      const viaContrato = await service.obterCalculoPorId(resultado.id);
      expect(viaContrato).not.toBeNull();
      expect(viaContrato!.valorEstimadoMateriais).toBe(
        resultado.valorMateriais,
      );
      expect(viaContrato!.itens.length).toBe(4);
    });

    it('deve rejeitar largura ou comprimento inválidos (E1)', async () => {
      await expect(
        service.calcularManual(
          {
            larguraM: 0,
            comprimentoM: 5,
            tipoAcabamento: 'PVC Branco',
            margemPerdaPercentual: 10,
          },
          usuarioMock,
        ),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.calcularManual(
          {
            larguraM: 4,
            comprimentoM: -1,
            tipoAcabamento: 'PVC Branco',
            margemPerdaPercentual: 10,
          },
          usuarioMock,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('deve rejeitar acabamento sem produtos cadastrados (E2)', async () => {
      await expect(
        service.calcularManual(
          {
            larguraM: 3,
            comprimentoM: 3,
            tipoAcabamento: 'Acabamento Inexistente',
            margemPerdaPercentual: 10,
          },
          usuarioMock,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('deve salvar nome com trim quando informado e retornar null quando omitido', async () => {
      const comNome = await service.calcularManual(
        {
          larguraM: 4,
          comprimentoM: 5,
          tipoAcabamento: 'PVC Branco',
          margemPerdaPercentual: 10,
          nome: '  Casa João - Sala  ',
        },
        usuarioMock,
      );
      expect(comNome.nome).toBe('Casa João - Sala');

      const buscadoComNome = await service.buscarPorId(comNome.id);
      expect(buscadoComNome.nome).toBe('Casa João - Sala');

      const semNome = await service.calcularManual(
        {
          larguraM: 4,
          comprimentoM: 5,
          tipoAcabamento: 'PVC Branco',
          margemPerdaPercentual: 10,
        },
        usuarioMock,
      );
      expect(semNome.nome).toBeNull();
    });
  });

  describe('interpretarComIa', () => {
    it('deve identificar múltiplos cômodos e somar áreas (R3)', async () => {
      iaMedidas.interpretar.mockResolvedValue({
        provedor: 'openrouter',
        tipoAcabamentoInferido: 'PVC Branco',
        comodos: [
          new ComodoIdentificado({
            nome: 'Cômodo 1',
            larguraM: 3,
            comprimentoM: 3,
          }),
          new ComodoIdentificado({
            nome: 'Cômodo 2',
            larguraM: 3,
            comprimentoM: 3,
          }),
          new ComodoIdentificado({
            nome: 'Cômodo 3',
            larguraM: 7,
            comprimentoM: 9,
          }),
        ],
      });

      const resultado = await service.interpretarComIa(
        {
          textoLivre: '2 cômodos de 3x3 e outro de 7x9, PVC branco',
          margemPerdaPercentual: 10,
        },
        usuarioMock,
      );

      // 2*(3*3) + 7*9 = 18 + 63 = 81
      expect(resultado.quantidadeComodos).toBe(3);
      expect(resultado.areaTotalM2).toBe(81);
      expect(resultado.origem).toBe('IA');
      expect(resultado.tipoAcabamento).toBe('PVC Branco');
      expect(resultado.avisoAcabamento).toBeNull();
      expect(resultado.itens.length).toBe(4);
    });

    it('deve selecionar o acabamento do catálogo citado no texto', async () => {
      iaMedidas.interpretar.mockResolvedValue({
        provedor: 'openrouter',
        tipoAcabamentoInferido: 'amadeirado',
        comodos: [
          new ComodoIdentificado({
            nome: 'Sala',
            larguraM: 3,
            comprimentoM: 4,
          }),
        ],
      });

      const resultado = await service.interpretarComIa(
        { textoLivre: 'sala de 3x4 com forro amadeirado', margemPerdaPercentual: 10 },
        usuarioMock,
      );

      expect(resultado.tipoAcabamento).toBe('PVC Amadeirado');
      expect(resultado.avisoAcabamento).toBeNull();
      expect(resultado.itens[0].descricao).toContain('Amadeirado');
    });

    it('deve usar PVC Branco e avisar quando o acabamento do texto não existe', async () => {
      iaMedidas.interpretar.mockResolvedValue({
        provedor: 'openrouter',
        tipoAcabamentoInferido: 'PVC Rosa',
        comodos: [
          new ComodoIdentificado({
            nome: 'Sala',
            larguraM: 3,
            comprimentoM: 4,
          }),
        ],
      });

      const resultado = await service.interpretarComIa(
        {
          textoLivre: 'sala de 3x4 com forro rosa',
          tipoAcabamento: 'PVC Amadeirado',
          margemPerdaPercentual: 10,
        },
        usuarioMock,
      );

      expect(resultado.tipoAcabamento).toBe('PVC Branco');
      expect(resultado.avisoAcabamento).toContain('não está disponível');
      expect(resultado.avisoAcabamento).toContain('PVC Rosa');
      expect(resultado.itens[0].descricao).toContain('Branco');
    });

    it('deve ler o acabamento no texto quando a IA não devolve o tipo', async () => {
      iaMedidas.interpretar.mockResolvedValue({
        provedor: 'openrouter',
        tipoAcabamentoInferido: null,
        comodos: [
          new ComodoIdentificado({
            nome: 'Sala',
            larguraM: 3,
            comprimentoM: 4,
          }),
        ],
      });

      const encontrado = await service.interpretarComIa(
        { textoLivre: 'sala de 3x4 com forro amadeirado', margemPerdaPercentual: 10 },
        usuarioMock,
      );
      expect(encontrado.tipoAcabamento).toBe('PVC Amadeirado');
      expect(encontrado.avisoAcabamento).toBeNull();

      const ausente = await service.interpretarComIa(
        { textoLivre: 'sala de 3x4 com forro rosa', margemPerdaPercentual: 10 },
        usuarioMock,
      );
      expect(ausente.tipoAcabamento).toBe('PVC Branco');
      expect(ausente.avisoAcabamento).toContain('não está disponível');
      expect(ausente.avisoAcabamento).toContain('rosa');
    });

    it('deve exigir texto livre (E1)', async () => {
      await expect(
        service.interpretarComIa({ textoLivre: '   ' }, usuarioMock),
      ).rejects.toThrow(BadRequestException);
      expect(iaMedidas.interpretar).not.toHaveBeenCalled();
    });

    it('deve propagar erro quando a IA não identificar medidas (E3)', async () => {
      iaMedidas.interpretar.mockRejectedValue(
        new BadRequestException({
          campo: 'textoLivre',
          motivo: 'Não foi possível identificar cômodos ou medidas',
        }),
      );

      await expect(
        service.interpretarComIa(
          { textoLivre: 'quero um orçamento rápido por favor' },
          usuarioMock,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('deve salvar e retornar nome na interpretação com IA', async () => {
      iaMedidas.interpretar.mockResolvedValue({
        provedor: 'openrouter',
        tipoAcabamentoInferido: 'PVC Branco',
        comodos: [
          new ComodoIdentificado({
            nome: 'Sala',
            larguraM: 3,
            comprimentoM: 4,
          }),
        ],
      });

      const resultado = await service.interpretarComIa(
        {
          textoLivre: 'sala de 3x4, PVC branco',
          margemPerdaPercentual: 10,
          nome: 'Apartamento Maria',
        },
        usuarioMock,
      );

      expect(resultado.nome).toBe('Apartamento Maria');
      const buscado = await service.buscarPorId(resultado.id);
      expect(buscado.nome).toBe('Apartamento Maria');
    });
  });

  describe('recalcular', () => {
    it('deve alterar acabamento/margem e recalcular', async () => {
      const original = await service.calcularManual(
        {
          larguraM: 4,
          comprimentoM: 5,
          tipoAcabamento: 'PVC Branco',
          margemPerdaPercentual: 10,
        },
        usuarioMock,
      );

      const recalculado = await service.recalcular(
        original.id,
        {
          tipoAcabamento: 'PVC Amadeirado',
          margemPerdaPercentual: 15,
        },
        usuarioMock,
      );

      expect(recalculado.id).toBe(original.id);
      expect(recalculado.tipoAcabamento).toBe('PVC Amadeirado');
      expect(recalculado.margemPerdaPercentual).toBe(15);
      expect(recalculado.areaTotalM2).toBe(20);
      expect(recalculado.valorMateriais).not.toBe(original.valorMateriais);
    });

    it('deve lançar NotFoundException para id inexistente', async () => {
      await expect(
        service.recalcular(
          'id-inexistente',
          { margemPerdaPercentual: 5 },
          usuarioMock,
        ),
      ).rejects.toThrow(NotFoundException);
    });

    it('deve preservar nome quando omitido, atualizar quando enviado e limpar quando vazio', async () => {
      const original = await service.calcularManual(
        {
          larguraM: 4,
          comprimentoM: 5,
          tipoAcabamento: 'PVC Branco',
          margemPerdaPercentual: 10,
          nome: 'Obra Inicial',
        },
        usuarioMock,
      );

      const preservado = await service.recalcular(
        original.id,
        { margemPerdaPercentual: 15 },
        usuarioMock,
      );
      expect(preservado.nome).toBe('Obra Inicial');

      const atualizado = await service.recalcular(
        original.id,
        { nome: '  Novo Nome  ' },
        usuarioMock,
      );
      expect(atualizado.nome).toBe('Novo Nome');

      const limpo = await service.recalcular(
        original.id,
        { nome: '   ' },
        usuarioMock,
      );
      expect(limpo.nome).toBeNull();
    });
  });

  describe('validação dos DTOs de nomeação', () => {
    it('deve rejeitar nome com 121 caracteres em CalcularManualDto, InterpretarIaDto e RecalcularDto', async () => {
      const nomeLongo = 'a'.repeat(121);

      const manualDto = plainToInstance(CalcularManualDto, {
        larguraM: 4,
        comprimentoM: 5,
        tipoAcabamento: 'PVC Branco',
        margemPerdaPercentual: 10,
        nome: nomeLongo,
      });
      const errosManual = await validate(manualDto);
      expect(errosManual.some((e) => e.property === 'nome')).toBe(true);

      const iaDto = plainToInstance(InterpretarIaDto, {
        textoLivre: 'sala 4x5',
        nome: nomeLongo,
      });
      const errosIa = await validate(iaDto);
      expect(errosIa.some((e) => e.property === 'nome')).toBe(true);

      const recalcularDto = plainToInstance(RecalcularDto, {
        nome: nomeLongo,
      });
      const errosRecalcular = await validate(recalcularDto);
      expect(errosRecalcular.some((e) => e.property === 'nome')).toBe(true);
    });
  });

  describe('listar (seletor)', () => {
    const criarCalculoSeed = (params: {
      id: string;
      nome?: string | null;
      tipoAcabamento?: string;
      tipoServico?: string;
      descricaoAmbientes?: string;
      dataCalculo: Date;
    }) =>
      new CalculoMateriais({
        id: params.id,
        nome: params.nome ?? null,
        origem: OrigemCalculoMateriais.MANUAL,
        tipoAcabamento: params.tipoAcabamento ?? 'PVC Branco',
        margemPerdaPercentual: 10,
        comodos: [
          new ComodoIdentificado({
            nome: 'Ambiente',
            larguraM: 4,
            comprimentoM: 5,
          }),
        ],
        areaTotalM2: 20,
        perimetroTotalM: 18,
        textoLivreOriginal: null,
        itens: [
          new ItemMaterialCalculado({
            produtoId: 'prod-1',
            produtoCodigo: 'PVC-200-BR-6M',
            descricao: 'Régua PVC',
            papelCalculo: PapelCalculoMaterial.REGUA,
            quantidade: 19,
            unidade: 'barra',
            valorUnitarioEstimado: 35,
          }),
        ],
        valorMateriais: 665,
        valorInstalacaoEstimada: 560,
        valorEstimadoTotal: 1225,
        tipoServico:
          params.tipoServico ??
          `Forro de ${params.tipoAcabamento ?? 'PVC Branco'}`,
        descricaoAmbientes: params.descricaoAmbientes ?? 'Sala (4x5m)',
        criadoPorId: usuarioMock.id,
        criadoPorNome: usuarioMock.nome,
        dataCalculo: params.dataCalculo,
      });

    it('retorna até 20 itens ordenados por dataCalculo DESC e id DESC com total real', async () => {
      const base = new Date('2026-10-01T10:00:00.000Z').getTime();
      for (let i = 1; i <= 25; i += 1) {
        await calculoRepository.create(
          criarCalculoSeed({
            id: `calc-${String(i).padStart(2, '0')}`,
            nome: `Obra ${i}`,
            dataCalculo: new Date(base + i * 60_000),
          }),
        );
      }

      const resultado = await service.listar();

      expect(resultado.itens).toHaveLength(20);
      expect(resultado.total).toBe(25);
      expect(resultado.limit).toBe(20);
      expect(resultado.itens[0].id).toBe('calc-25');
      expect(resultado.itens[19].id).toBe('calc-06');
    });

    it('usa id DESC como desempate quando dataCalculo é igual', async () => {
      const mesmaData = new Date('2026-10-10T12:00:00.000Z');
      await calculoRepository.create(
        criarCalculoSeed({ id: 'calc-a', nome: 'A', dataCalculo: mesmaData }),
      );
      await calculoRepository.create(
        criarCalculoSeed({ id: 'calc-c', nome: 'C', dataCalculo: mesmaData }),
      );
      await calculoRepository.create(
        criarCalculoSeed({ id: 'calc-b', nome: 'B', dataCalculo: mesmaData }),
      );

      const resultado = await service.listar();
      expect(resultado.itens.map((c) => c.id)).toEqual([
        'calc-c',
        'calc-b',
        'calc-a',
      ]);
    });

    it('filtra case-insensitive por nome, tipoAcabamento, descricaoAmbientes ou tipoServico e aplica limit com total real', async () => {
      const base = new Date('2026-10-01T10:00:00.000Z').getTime();
      await calculoRepository.create(
        criarCalculoSeed({
          id: 'match-nome',
          nome: 'Reforma COZINHA Sul',
          dataCalculo: new Date(base + 1_000),
        }),
      );
      await calculoRepository.create(
        criarCalculoSeed({
          id: 'match-acabamento',
          nome: 'Obra 2',
          tipoAcabamento: 'PVC Cozinha Especial',
          dataCalculo: new Date(base + 2_000),
        }),
      );
      await calculoRepository.create(
        criarCalculoSeed({
          id: 'match-ambientes',
          nome: 'Obra 3',
          descricaoAmbientes: 'Cozinha Gourmet (3x4m)',
          dataCalculo: new Date(base + 3_000),
        }),
      );
      await calculoRepository.create(
        criarCalculoSeed({
          id: 'match-servico',
          nome: 'Obra 4',
          tipoServico: 'Forro para cozinha industrial',
          dataCalculo: new Date(base + 4_000),
        }),
      );
      await calculoRepository.create(
        criarCalculoSeed({
          id: 'match-extra-1',
          nome: 'Cozinha Extra 1',
          dataCalculo: new Date(base + 5_000),
        }),
      );
      await calculoRepository.create(
        criarCalculoSeed({
          id: 'match-extra-2',
          nome: 'Cozinha Extra 2',
          dataCalculo: new Date(base + 6_000),
        }),
      );
      await calculoRepository.create(
        criarCalculoSeed({
          id: 'sem-match',
          nome: 'Escritório Central',
          dataCalculo: new Date(base + 7_000),
        }),
      );

      const resultado = await service.listar({ busca: '  cozinha ', limit: 5 });

      expect(resultado.total).toBe(6);
      expect(resultado.limit).toBe(5);
      expect(resultado.itens).toHaveLength(5);
      expect(resultado.itens.map((c) => c.id)).toEqual([
        'match-extra-2',
        'match-extra-1',
        'match-servico',
        'match-ambientes',
        'match-acabamento',
      ]);
    });
  });
});
