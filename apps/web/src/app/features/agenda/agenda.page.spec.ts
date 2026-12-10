import {
  ComponentFixture,
  TestBed,
  fakeAsync,
  tick,
} from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { formatCurrency } from '../../core/format';
import { PAGINA_TAMANHO_PADRAO } from '../../shared/ui/pagination/paginacao-api';
import { SELETOR_LIMITE_PADRAO } from '../../shared/ui/searchable-select/seletor-api';
import { OrcamentoDto, OrcamentosApi } from '../orcamentos/orcamentos.api';
import { AgendaApi } from './agenda.api';
import { AgendaPage } from './agenda.page';

function criarOrcamentoAprovado(
  overrides: Partial<OrcamentoDto> = {},
): OrcamentoDto {
  return {
    id: 'orc-1',
    numero: 1005,
    calculoMateriaisId: 'calc-1',
    cliente: {
      nome: 'Maria Silva',
      telefone: '11987654321',
      enderecoObra: 'Av. Brasil, 500',
      cpfCnpj: '12345678909',
    },
    tipoServico: 'Instalação de Forro PVC',
    descricaoObra: 'Forro PVC branco na sala e cozinha',
    itens: [],
    valorMateriais: 1200,
    valorMaoDeObra: 800,
    valorDesconto: 0,
    valorTotal: 2000,
    validadeDias: 15,
    dataValidade: null,
    situacao: 'Aprovado',
    possuiAgendamento: false,
    dataEmissao: '2026-12-01T10:00:00.000Z',
    criadoPorNome: 'Admin',
    criadoEm: '2026-12-01T10:00:00.000Z',
    atualizadoEm: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

describe('AgendaPage', () => {
  let fixture: ComponentFixture<AgendaPage>;
  let component: AgendaPage;
  let agendaApiSpy: jasmine.SpyObj<AgendaApi>;
  let orcamentosApiSpy: jasmine.SpyObj<OrcamentosApi>;
  let routerSpy: jasmine.SpyObj<Router>;

  beforeEach(async () => {
    agendaApiSpy = jasmine.createSpyObj<AgendaApi>('AgendaApi', [
      'listar',
      'buscar',
      'criar',
      'atualizar',
      'excluir',
    ]);
    agendaApiSpy.listar.and.returnValue(
      of({
        agendamentos: [],
        total: 0,
        page: 1,
        limit: PAGINA_TAMANHO_PADRAO,
        totalPages: 1,
      }),
    );

    orcamentosApiSpy = jasmine.createSpyObj<OrcamentosApi>('OrcamentosApi', [
      'aprovados',
      'buscar',
    ]);
    orcamentosApiSpy.aprovados.and.returnValue(
      of({ itens: [], total: 0, limit: SELETOR_LIMITE_PADRAO }),
    );

    routerSpy = jasmine.createSpyObj<Router>('Router', ['navigate']);

    await TestBed.configureTestingModule({
      imports: [AgendaPage],
      providers: [
        { provide: AgendaApi, useValue: agendaApiSpy },
        { provide: OrcamentosApi, useValue: orcamentosApiSpy },
        { provide: Router, useValue: routerSpy },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParamMap: convertToParamMap({}) },
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AgendaPage);
    component = fixture.componentInstance;
  });

  it('ngOnInit nao deve chamar orcamentosApi.aprovados antecipadamente', () => {
    fixture.detectChanges();

    expect(orcamentosApiSpy.aprovados).not.toHaveBeenCalled();
  });

  it('ao abrir modal Novo servico e abrir #ag-orc deve consultar aprovados com busca vazia e apos debounce com "#1005"', fakeAsync(() => {
    const inicial = criarOrcamentoAprovado({ id: 'orc-1', numero: 1001 });
    const filtrado = criarOrcamentoAprovado({ id: 'orc-5', numero: 1005 });

    orcamentosApiSpy.aprovados.and.callFake((opts) => {
      if (opts?.busca === '#1005') {
        return of({
          itens: [filtrado],
          total: 1,
          limit: SELETOR_LIMITE_PADRAO,
        });
      }
      return of({
        itens: [inicial],
        total: 1,
        limit: SELETOR_LIMITE_PADRAO,
      });
    });

    fixture.detectChanges();
    component.abrirNovo();
    fixture.detectChanges();
    tick();

    expect(orcamentosApiSpy.aprovados).not.toHaveBeenCalled();

    const trigger = fixture.nativeElement.querySelector(
      '#ag-orc',
    ) as HTMLButtonElement;
    expect(trigger).not.toBeNull();
    trigger.click();
    fixture.detectChanges();

    expect(orcamentosApiSpy.aprovados).toHaveBeenCalledWith({
      busca: '',
      limit: SELETOR_LIMITE_PADRAO,
    });

    const inputBusca = fixture.nativeElement.querySelector(
      '.select__panel input',
    ) as HTMLInputElement;
    expect(inputBusca).not.toBeNull();
    inputBusca.value = '#1005';
    inputBusca.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    tick(250);
    fixture.detectChanges();

    expect(orcamentosApiSpy.aprovados).toHaveBeenCalledWith({
      busca: '#1005',
      limit: SELETOR_LIMITE_PADRAO,
    });

    const opcoes = Array.from(
      fixture.nativeElement.querySelectorAll('[role="listbox"] [role="option"]'),
    ) as HTMLButtonElement[];
    expect(opcoes.length).toBe(1);
    expect(opcoes[0].textContent).toContain(
      `#1005 — Maria Silva (${formatCurrency(2000)})`,
    );
    expect(opcoes[0].textContent).toContain('Instalação de Forro PVC');
  }));

  it('ao selecionar uma opcao deve preencher orcamentoEscolhido com OrcamentoDto e atualizar descricaoServico, clienteTelefone e clienteCpfCnpj formatados', fakeAsync(() => {
    const orcamento = criarOrcamentoAprovado({
      id: 'orc-1005',
      numero: 1005,
      cliente: {
        nome: 'Carlos Souza',
        telefone: '11987654321',
        enderecoObra: 'Rua das Palmeiras, 42',
        cpfCnpj: '12345678909',
      },
      tipoServico: 'Forro Drywall',
      descricaoObra: 'Instalação completa sala e corredor',
    });

    orcamentosApiSpy.aprovados.and.returnValue(
      of({ itens: [orcamento], total: 1, limit: SELETOR_LIMITE_PADRAO }),
    );

    fixture.detectChanges();
    component.abrirNovo();
    fixture.detectChanges();
    tick();

    const trigger = fixture.nativeElement.querySelector(
      '#ag-orc',
    ) as HTMLButtonElement;
    trigger.click();
    fixture.detectChanges();

    const opcao = fixture.nativeElement.querySelector(
      '[role="listbox"] [role="option"]',
    ) as HTMLButtonElement;
    expect(opcao).not.toBeNull();
    opcao.click();
    fixture.detectChanges();

    expect(component.orcamentoEscolhido()).toEqual(orcamento);
    expect(component.form.controls.orcamentoId.value).toBe('orc-1005');
    expect(component.form.controls.descricaoServico.value).toBe(
      'Instalação completa sala e corredor',
    );
    expect(component.form.controls.clienteTelefone.value).toBe(
      '(11) 98765-4321',
    );
    expect(component.form.controls.clienteCpfCnpj.value).toBe(
      '123.456.789-09',
    );
  }));
});
