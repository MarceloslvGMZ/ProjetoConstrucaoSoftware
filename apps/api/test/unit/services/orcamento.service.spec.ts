import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { UsuarioAutenticado } from '../../../src/auth/usuario-autenticado';
import { CreateOrcamentoDto } from '../../../src/models/orcamento/create-orcamento.dto';
import { SituacaoOrcamento } from '../../../src/models/orcamento/orcamento.model';
import { OrcamentoRepository } from '../../../src/repositories/orcamento.repository';
import {
  CalculoMateriaisContract,
  CalculoMateriaisStubService,
} from '../../../src/services/contracts/calculo-materiais.contract';
import { OrcamentoService } from '../../../src/services/orcamento.service';
import { FakeOrcamentoRepository } from '../../helpers/fake-repositories';

describe('OrcamentoService (CU06 – Emitir Orçamento)', () => {
  let service: OrcamentoService;

  const usuarioMock: UsuarioAutenticado = {
    id: 'user-vendas-1',
    nome: 'Vendedor Teste',
    email: 'vendas@forros.com',
    funcao: 'Vendas',
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrcamentoService,
        { provide: OrcamentoRepository, useClass: FakeOrcamentoRepository },
        {
          provide: CalculoMateriaisContract,
          useClass: CalculoMateriaisStubService,
        },
      ],
    }).compile();

    service = module.get<OrcamentoService>(OrcamentoService);
  });

  it('deve ser instanciado corretamente', () => {
    expect(service).toBeDefined();
  });

  describe('criar', () => {
    it('deve concretizar o orçamento a partir do cálculo de materiais sob encomenda sem exigir CPF', async () => {
      const dto: CreateOrcamentoDto = {
        calculoMateriaisId: 'calc-pvc-001',
        cliente: {
          nome: 'Roberto Carlos',
          telefone: '(11) 99999-1234',
          enderecoObra: 'Av. Paulista, 1000',
        },
        valorMaoDeObra: 600,
        valorDesconto: 50,
        validadeDias: 15,
        emitirImediatamente: true,
      };

      const orcamento = await service.criar(dto, usuarioMock);

      expect(orcamento).toBeDefined();
      expect(orcamento.numero).toBeGreaterThanOrEqual(1001);
      expect(orcamento.cliente.nome).toBe('Roberto Carlos');
      expect(orcamento.tipoServico).toBe('Forro de PVC Branco');
      expect(orcamento.valorMateriais).toBe(1450.0);
      expect(orcamento.valorMaoDeObra).toBe(600);
      expect(orcamento.valorDesconto).toBe(50);
      // Total = 1450 + 600 - 50 = 2000
      expect(orcamento.valorTotal).toBe(2000);
      expect(orcamento.situacao).toBe(SituacaoOrcamento.EMITIDO);
      expect(orcamento.dataEmissao).toBeDefined();
      expect(orcamento.itens.length).toBe(4);
      expect(orcamento.historico.length).toBe(1);
      expect(orcamento.historico[0].acao).toBe('CRIACAO');
    });

    it('deve permitir criar orçamento sem telefone e sem CPF/CNPJ', async () => {
      const orcamento = await service.criar(
        {
          calculoMateriaisId: 'calc-pvc-001',
          cliente: {
            nome: 'João Sem Contato',
            enderecoObra: 'Rua Sem Telefone, 10',
          },
          valorMaoDeObra: 400,
        },
        usuarioMock,
      );

      expect(orcamento.cliente.telefone).toBeUndefined();
      expect(orcamento.cliente.cpfCnpj).toBeUndefined();
    });

    it('deve aceitar CPF válido quando preenchido', async () => {
      const orcamento = await service.criar(
        {
          calculoMateriaisId: 'calc-pvc-001',
          cliente: {
            nome: 'Maria Oliveira',
            telefone: '(11) 98765-4321',
            enderecoObra: 'Rua A, 10',
            cpfCnpj: '529.982.247-25',
          },
          valorMaoDeObra: 400,
        },
        usuarioMock,
      );

      expect(orcamento.cliente.cpfCnpj).toBe('529.982.247-25');
    });

    it('deve rejeitar telefone com formato inválido', async () => {
      await expect(
        service.criar(
          {
            calculoMateriaisId: 'calc-pvc-001',
            cliente: {
              nome: 'Teste Telefone',
              telefone: 'abc-1234',
              enderecoObra: 'Rua Teste',
            },
            valorMaoDeObra: 500,
          },
          usuarioMock,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('deve rejeitar CPF com formato ou dígitos verificadores inválidos', async () => {
      await expect(
        service.criar(
          {
            calculoMateriaisId: 'calc-pvc-001',
            cliente: {
              nome: 'Teste CPF',
              telefone: '(11) 98765-4321',
              enderecoObra: 'Rua Teste',
              cpfCnpj: '111.111.111-11',
            },
            valorMaoDeObra: 500,
          },
          usuarioMock,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('deve lançar NotFoundException se o cálculo de materiais não existir', async () => {
      const dto: CreateOrcamentoDto = {
        calculoMateriaisId: 'calc-inexistente',
        cliente: {
          nome: 'Teste',
          telefone: '(11) 98765-4321',
          enderecoObra: 'Rua Teste',
        },
        valorMaoDeObra: 500,
      };

      await expect(service.criar(dto, usuarioMock)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('deve lançar BadRequestException se o desconto for superior ao subtotal', async () => {
      const dto: CreateOrcamentoDto = {
        calculoMateriaisId: 'calc-pvc-001', // valorMateriais = 1450
        cliente: {
          nome: 'Teste',
          telefone: '(11) 98765-4321',
          enderecoObra: 'Rua Teste',
        },
        valorMaoDeObra: 50, // subtotal = 1500
        valorDesconto: 1600, // desconto > subtotal
      };

      await expect(service.criar(dto, usuarioMock)).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('edição, aprovação e exclusão', () => {
    it('deve permitir aprovar orçamento emitido e disponibilizá-lo para agendamento', async () => {
      const orcamentoCriado = await service.criar(
        {
          calculoMateriaisId: 'calc-pvc-001',
          cliente: {
            nome: 'Cliente Aprovador',
            telefone: '11999998888',
            enderecoObra: 'Rua Central, 50',
          },
          valorMaoDeObra: 500,
        },
        usuarioMock,
      );

      const aprovado = await service.aprovar(orcamentoCriado.id, usuarioMock);
      expect(aprovado.situacao).toBe(SituacaoOrcamento.APROVADO);

      const disponiveis = await service.listarAprovadosParaAgendamento();
      expect(disponiveis.itens.some((o) => o.id === aprovado.id)).toBe(true);
      expect(disponiveis.total).toBe(1);
      expect(disponiveis.limit).toBe(20);
    });

    it('deve permitir alterar orçamento independente do estado e atualizar cálculo de materiais', async () => {
      const orcamentoCriado = await service.criar(
        {
          calculoMateriaisId: 'calc-pvc-001',
          cliente: {
            nome: 'Cliente Aprovado',
            telefone: '(11) 99999-8888',
            enderecoObra: 'Rua Central, 50',
          },
          valorMaoDeObra: 500,
        },
        usuarioMock,
      );

      await service.aprovar(orcamentoCriado.id, usuarioMock);
      await service.marcarAgendamentoVinculado(orcamentoCriado.id, true);

      const atualizado = await service.atualizar(
        orcamentoCriado.id,
        {
          calculoMateriaisId: 'calc-drywall-002',
          valorMaoDeObra: 700,
          situacao: SituacaoOrcamento.CANCELADO,
        },
        usuarioMock,
      );

      expect(atualizado.calculoMateriaisId).toBe('calc-drywall-002');
      expect(atualizado.tipoServico).toBe('Drywall Rebaixamento');
      expect(atualizado.valorMateriais).toBe(2890.0);
      expect(atualizado.valorTotal).toBe(3590.0);
      expect(atualizado.situacao).toBe(SituacaoOrcamento.CANCELADO);
    });

    it('deve permitir exclusão de orçamento independente do estado quando não possui agendamento', async () => {
      const orcamentoCriado = await service.criar(
        {
          calculoMateriaisId: 'calc-pvc-001',
          cliente: {
            nome: 'Cliente Emitido',
            telefone: '(11) 99999-8888',
            enderecoObra: 'Rua Central, 50',
          },
          valorMaoDeObra: 500,
          emitirImediatamente: true,
        },
        usuarioMock,
      );

      await service.aprovar(orcamentoCriado.id, usuarioMock);
      await expect(service.excluir(orcamentoCriado.id)).resolves.toBeUndefined();
      await expect(service.buscarPorId(orcamentoCriado.id)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('não deve permitir exclusão de orçamento que possui agendamento ativo', async () => {
      const orcamentoCriado = await service.criar(
        {
          calculoMateriaisId: 'calc-pvc-001',
          cliente: {
            nome: 'Cliente Agendado',
            telefone: '(11) 99999-8888',
            enderecoObra: 'Rua Central, 50',
          },
          valorMaoDeObra: 500,
          emitirImediatamente: true,
        },
        usuarioMock,
      );

      await service.marcarAgendamentoVinculado(orcamentoCriado.id, true);

      await expect(service.excluir(orcamentoCriado.id)).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('listar com paginação', () => {
    it('pagina orçamentos ordenados por numero DESC e retorna metadados corretos', async () => {
      for (let i = 1; i <= 3; i += 1) {
        await service.criar(
          {
            calculoMateriaisId: 'calc-pvc-001',
            cliente: {
              nome: `Cliente ${i}`,
              telefone: '(11) 98888-7777',
              enderecoObra: `Rua ${i}, 100`,
            },
            valorMaoDeObra: 400 + i * 50,
          },
          usuarioMock,
        );
      }

      const pagina1 = await service.listar({ page: 1, limit: 2 });

      expect(pagina1.total).toBe(3);
      expect(pagina1.page).toBe(1);
      expect(pagina1.limit).toBe(2);
      expect(pagina1.totalPages).toBe(2);
      expect(pagina1.orcamentos).toHaveLength(2);
      expect(pagina1.orcamentos.map((o) => o.numero)).toEqual([1003, 1002]);

      const pagina2 = await service.listar({ page: 2, limit: 2 });

      expect(pagina2.total).toBe(3);
      expect(pagina2.page).toBe(2);
      expect(pagina2.limit).toBe(2);
      expect(pagina2.totalPages).toBe(2);
      expect(pagina2.orcamentos).toHaveLength(1);
      expect(pagina2.orcamentos[0].numero).toBe(1001);
    });
  });

  describe('listarAprovadosParaAgendamento (seletor)', () => {
    const criarEAprovar = async (params: {
      nome: string;
      enderecoObra?: string;
      calculoMateriaisId?: string;
      aprovar?: boolean;
      agendado?: boolean;
    }) => {
      const criado = await service.criar(
        {
          calculoMateriaisId: params.calculoMateriaisId ?? 'calc-pvc-001',
          cliente: {
            nome: params.nome,
            telefone: '(11) 98888-7777',
            enderecoObra: params.enderecoObra ?? 'Rua Padrão, 100',
          },
          valorMaoDeObra: 500,
          emitirImediatamente: true,
        },
        usuarioMock,
      );
      if (params.aprovar !== false) {
        await service.aprovar(criado.id, usuarioMock);
      }
      if (params.agendado) {
        await service.marcarAgendamentoVinculado(criado.id, true);
      }
      return criado;
    };

    it('filtra apenas Aprovado sem agendamento, ordena por numero DESC e aplica limit com total real', async () => {
      await criarEAprovar({ nome: 'Emitido Não Aprovado', aprovar: false }); // 1001
      const o2 = await criarEAprovar({ nome: 'Maria Silva' }); // 1002
      await criarEAprovar({ nome: 'Já Agendado', agendado: true }); // 1003
      const o4 = await criarEAprovar({
        nome: 'Carlos Souza',
        calculoMateriaisId: 'calc-drywall-002',
      }); // 1004
      const o5 = await criarEAprovar({
        nome: 'Ana Paula',
        enderecoObra: 'Av. Brasil, 500',
      }); // 1005

      const todos = await service.listarAprovadosParaAgendamento();
      expect(todos.total).toBe(3);
      expect(todos.limit).toBe(20);
      expect(todos.itens.map((o) => o.numero)).toEqual([
        o5.numero,
        o4.numero,
        o2.numero,
      ]);

      const limitado = await service.listarAprovadosParaAgendamento({
        limit: 2,
      });
      expect(limitado.total).toBe(3);
      expect(limitado.limit).toBe(2);
      expect(limitado.itens).toHaveLength(2);
      expect(limitado.itens.map((o) => o.numero)).toEqual([
        o5.numero,
        o4.numero,
      ]);
    });

    it('busca por nome do cliente, #<numero>, #ORC-<numero>, tipoServico e enderecoObra', async () => {
      await criarEAprovar({ nome: 'Primeiro Cliente' }); // 1001
      const alvo = await criarEAprovar({
        nome: 'Maria Fernanda',
        enderecoObra: 'Alameda das Flores, 42',
        calculoMateriaisId: 'calc-drywall-002',
      }); // 1002
      await criarEAprovar({ nome: 'Terceiro Cliente' }); // 1003

      const porNome = await service.listarAprovadosParaAgendamento({
        busca: 'fernanda',
      });
      expect(porNome.itens.map((o) => o.id)).toEqual([alvo.id]);

      const porHashNumero = await service.listarAprovadosParaAgendamento({
        busca: `#${alvo.numero}`,
      });
      expect(porHashNumero.itens.map((o) => o.id)).toEqual([alvo.id]);

      const porOrcPrefixo = await service.listarAprovadosParaAgendamento({
        busca: `#ORC-${alvo.numero}`,
      });
      expect(porOrcPrefixo.itens.map((o) => o.id)).toEqual([alvo.id]);

      const porEndereco = await service.listarAprovadosParaAgendamento({
        busca: 'flores',
      });
      expect(porEndereco.itens.map((o) => o.id)).toEqual([alvo.id]);

      const porServico = await service.listarAprovadosParaAgendamento({
        busca: 'drywall',
      });
      expect(porServico.itens.map((o) => o.id)).toEqual([alvo.id]);
    });
  });
});
