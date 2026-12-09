import { BadRequestException, ConflictException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { UsuarioAutenticado } from '../../../src/auth/usuario-autenticado';
import { CreateAgendamentoDto } from '../../../src/models/agenda/create-agendamento.dto';
import { SituacaoAgendamento } from '../../../src/models/agenda/agendamento.model';
import { AgendamentoRepository } from '../../../src/repositories/agendamento.repository';
import { OrcamentoRepository } from '../../../src/repositories/orcamento.repository';
import {
  CalculoMateriaisContract,
  CalculoMateriaisStubService,
} from '../../../src/services/contracts/calculo-materiais.contract';
import { AgendaService } from '../../../src/services/agenda.service';
import { OrcamentoService } from '../../../src/services/orcamento.service';
import {
  FakeAgendamentoRepository,
  FakeOrcamentoRepository,
} from '../../helpers/fake-repositories';

describe('AgendaService (CU07 – Manter Agenda)', () => {
  let agendaService: AgendaService;
  let orcamentoService: OrcamentoService;

  const usuarioMock: UsuarioAutenticado = {
    id: 'user-instala-1',
    nome: 'Instalador Teste',
    email: 'instalacao@forros.com',
    funcao: 'Instalacao',
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AgendaService,
        {
          provide: AgendamentoRepository,
          useClass: FakeAgendamentoRepository,
        },
        OrcamentoService,
        { provide: OrcamentoRepository, useClass: FakeOrcamentoRepository },
        {
          provide: CalculoMateriaisContract,
          useClass: CalculoMateriaisStubService,
        },
      ],
    }).compile();

    agendaService = module.get<AgendaService>(AgendaService);
    orcamentoService = module.get<OrcamentoService>(OrcamentoService);
  });

  it('deve ser instanciado corretamente', () => {
    expect(agendaService).toBeDefined();
    expect(orcamentoService).toBeDefined();
  });

  describe('criar', () => {
    it('deve agendar uma ordem de serviço vinculada a um orçamento aprovado', async () => {
      const orcamento = await orcamentoService.criar(
        {
          calculoMateriaisId: 'calc-pvc-001',
          cliente: {
            nome: 'Marina Santos',
            telefone: '(11) 98888-7777',
            enderecoObra: 'Rua das Palmeiras, 300',
          },
          valorMaoDeObra: 600,
        },
        usuarioMock,
      );
      await orcamentoService.aprovar(orcamento.id, usuarioMock);

      const dto: CreateAgendamentoDto = {
        orcamentoId: orcamento.id,
        dataInicio: '2026-11-25T08:00:00.000Z',
        dataFimPrevisao: '2026-11-25T17:00:00.000Z',
        descricaoServico: 'Instalação completa com cantoneiras',
        equipeOuInstalador: 'Equipe 1',
      };

      const agendamento = await agendaService.criar(dto, usuarioMock);

      expect(agendamento).toBeDefined();
      expect(agendamento.orcamentoId).toBe(orcamento.id);
      expect(agendamento.numeroOrcamento).toBe(orcamento.numero);
      expect(agendamento.clienteNome).toBe('Marina Santos');
      expect(agendamento.valorAcordado).toBe(orcamento.valorTotal);
      expect(agendamento.materiaisResumo.length).toBeGreaterThan(0);
      expect(agendamento.situacao).toBe(SituacaoAgendamento.AGENDADO);

      const orcamentoConsultado = await orcamentoService.buscarPorId(
        orcamento.id,
      );
      expect(orcamentoConsultado.possuiAgendamento).toBe(true);
    });

    it('deve rejeitar agendamento se o orçamento não estiver aprovado', async () => {
      const orcamento = await orcamentoService.criar(
        {
          calculoMateriaisId: 'calc-pvc-001',
          cliente: {
            nome: 'Cliente Não Aprovado',
            telefone: '11988887777',
            enderecoObra: 'Rua X',
          },
          valorMaoDeObra: 500,
        },
        usuarioMock,
      );

      const dto: CreateAgendamentoDto = {
        orcamentoId: orcamento.id,
        dataInicio: '2026-11-25T08:00:00.000Z',
        descricaoServico: 'Instalação',
      };

      await expect(agendaService.criar(dto, usuarioMock)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('deve impedir duplicidade de agendamento ativo para o mesmo orçamento', async () => {
      const orcamento = await orcamentoService.criar(
        {
          calculoMateriaisId: 'calc-pvc-001',
          cliente: {
            nome: 'Cliente Duplicidade',
            telefone: '11988887777',
            enderecoObra: 'Rua Y',
          },
          valorMaoDeObra: 500,
        },
        usuarioMock,
      );
      await orcamentoService.aprovar(orcamento.id, usuarioMock);

      const dto: CreateAgendamentoDto = {
        orcamentoId: orcamento.id,
        dataInicio: '2026-11-25T08:00:00.000Z',
        descricaoServico: 'Primeiro agendamento',
      };

      await agendaService.criar(dto, usuarioMock);

      await expect(agendaService.criar(dto, usuarioMock)).rejects.toThrow(
        ConflictException,
      );
    });

    it('deve impedir exclusão de agendamento Em Andamento ou Concluído e permitir nos demais estados', async () => {
      const orcamento = await orcamentoService.criar(
        {
          calculoMateriaisId: 'calc-pvc-001',
          cliente: {
            nome: 'Cliente Exclusão',
            telefone: '11988887777',
            enderecoObra: 'Rua Z',
          },
          valorMaoDeObra: 500,
        },
        usuarioMock,
      );
      await orcamentoService.aprovar(orcamento.id, usuarioMock);

      const agendamento = await agendaService.criar(
        {
          orcamentoId: orcamento.id,
          dataInicio: '2026-11-25T08:00:00.000Z',
          descricaoServico: 'Agendamento teste exclusão',
        },
        usuarioMock,
      );

      await agendaService.atualizar(agendamento.id, {
        situacao: SituacaoAgendamento.EM_ANDAMENTO,
      });
      await expect(agendaService.excluir(agendamento.id)).rejects.toThrow(
        BadRequestException,
      );

      await agendaService.atualizar(agendamento.id, {
        situacao: SituacaoAgendamento.CONCLUIDO,
      });
      await expect(agendaService.excluir(agendamento.id)).rejects.toThrow(
        BadRequestException,
      );

      await agendaService.atualizar(agendamento.id, {
        situacao: SituacaoAgendamento.AGENDADO,
      });
      await agendaService.excluir(agendamento.id);

      const orcamentoLiberado = await orcamentoService.buscarPorId(
        orcamento.id,
      );
      expect(orcamentoLiberado.possuiAgendamento).toBe(false);
    });

    it('deve permitir alterar dados e cálculo de materiais em qualquer estado e validar telefone/CPF', async () => {
      const orcamento = await orcamentoService.criar(
        {
          calculoMateriaisId: 'calc-pvc-001',
          cliente: {
            nome: 'Cliente Edição',
            telefone: '(11) 98888-7777',
            enderecoObra: 'Rua Original, 10',
          },
          valorMaoDeObra: 500,
        },
        usuarioMock,
      );
      await orcamentoService.aprovar(orcamento.id, usuarioMock);

      const agendamento = await agendaService.criar(
        {
          orcamentoId: orcamento.id,
          dataInicio: '2026-11-25T08:00:00.000Z',
          descricaoServico: 'Serviço inicial',
        },
        usuarioMock,
      );

      await agendaService.atualizar(agendamento.id, {
        situacao: SituacaoAgendamento.CONCLUIDO,
      });

      const atualizado = await agendaService.atualizar(agendamento.id, {
        clienteNome: 'Cliente Atualizado',
        clienteTelefone: '(11) 97777-6666',
        clienteCpfCnpj: '529.982.247-25',
        enderecoObra: 'Rua Nova, 99',
        calculoMateriaisId: 'calc-drywall-002',
      });

      expect(atualizado.clienteNome).toBe('Cliente Atualizado');
      expect(atualizado.clienteTelefone).toBe('(11) 97777-6666');
      expect(atualizado.clienteCpfCnpj).toBe('529.982.247-25');
      expect(atualizado.enderecoObra).toBe('Rua Nova, 99');
      expect(atualizado.tipoServico).toBe('Drywall Rebaixamento');
      expect(atualizado.valorAcordado).toBe(3390.0);

      await expect(
        agendaService.atualizar(agendamento.id, {
          clienteTelefone: 'telefone-invalido',
        }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        agendaService.atualizar(agendamento.id, {
          clienteCpfCnpj: '123.456.789-00',
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('listar com paginação', () => {
    it('pagina agendamentos ordenados por dataInicio ASC e retorna metadados corretos', async () => {
      const datas = [
        '2026-11-30T08:00:00.000Z',
        '2026-11-20T08:00:00.000Z',
        '2026-11-25T08:00:00.000Z',
      ];

      for (let i = 0; i < datas.length; i += 1) {
        const orcamento = await orcamentoService.criar(
          {
            calculoMateriaisId: 'calc-pvc-001',
            cliente: {
              nome: `Cliente Agenda ${i + 1}`,
              telefone: '(11) 98888-7777',
              enderecoObra: `Rua ${i + 1}, 50`,
            },
            valorMaoDeObra: 500,
          },
          usuarioMock,
        );
        await orcamentoService.aprovar(orcamento.id, usuarioMock);
        await agendaService.criar(
          {
            orcamentoId: orcamento.id,
            dataInicio: datas[i],
            descricaoServico: `Serviço ${i + 1}`,
          },
          usuarioMock,
        );
      }

      const pagina1 = await agendaService.listar({ page: 1, limit: 2 });

      expect(pagina1.total).toBe(3);
      expect(pagina1.page).toBe(1);
      expect(pagina1.limit).toBe(2);
      expect(pagina1.totalPages).toBe(2);
      expect(pagina1.agendamentos).toHaveLength(2);
      expect(
        pagina1.agendamentos.map((a) => new Date(a.dataInicio).toISOString()),
      ).toEqual(['2026-11-20T08:00:00.000Z', '2026-11-25T08:00:00.000Z']);

      const pagina2 = await agendaService.listar({ page: 2, limit: 2 });

      expect(pagina2.total).toBe(3);
      expect(pagina2.page).toBe(2);
      expect(pagina2.limit).toBe(2);
      expect(pagina2.totalPages).toBe(2);
      expect(pagina2.agendamentos).toHaveLength(1);
      expect(new Date(pagina2.agendamentos[0].dataInicio).toISOString()).toBe(
        '2026-11-30T08:00:00.000Z',
      );
    });
  });
});
