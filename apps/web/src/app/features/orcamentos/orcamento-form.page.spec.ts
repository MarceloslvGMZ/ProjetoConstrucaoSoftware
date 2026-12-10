import {
  ComponentFixture,
  TestBed,
  fakeAsync,
  tick,
} from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { formatCurrency, formatDate } from '../../core/format';
import { SELETOR_LIMITE_PADRAO } from '../../shared/ui/searchable-select/seletor-api';
import { CalculoDto, CalculosApi } from '../calculadora/calculos.api';
import { OrcamentoFormPage } from './orcamento-form.page';
import { OrcamentoDto, OrcamentosApi } from './orcamentos.api';

function criarCalculo(overrides: Partial<CalculoDto> = {}): CalculoDto {
  return {
    id: 'calc-1',
    nome: null,
    origem: 'MANUAL',
    tipoAcabamento: 'PVC Branco',
    avisoAcabamento: null,
    margemPerdaPercentual: 10,
    comodos: [
      {
        nome: 'Sala',
        larguraM: 4,
        comprimentoM: 5,
        areaM2: 20,
        dimensoesInferidas: false,
      },
    ],
    quantidadeComodos: 1,
    areaTotalM2: 20,
    perimetroTotalM: 18,
    textoLivreOriginal: null,
    itens: [],
    valorMateriais: 850,
    valorInstalacaoEstimada: 600,
    valorEstimadoTotal: 1450,
    tipoServico: 'Instalação',
    descricaoAmbientes: '1 cômodo (20 m²)',
    dataCalculo: '2026-12-09T12:00:00.000Z',
    ...overrides,
  };
}

function criarOrcamento(overrides: Partial<OrcamentoDto> = {}): OrcamentoDto {
  return {
    id: 'orc-1',
    numero: 101,
    calculoMateriaisId: 'calc-antigo',
    cliente: {
      nome: 'Cliente Teste',
      telefone: '(11) 99999-8888',
      enderecoObra: 'Rua das Flores, 100',
    },
    tipoServico: 'Instalação',
    descricaoObra: '1 cômodo (20 m²)',
    itens: [],
    valorMateriais: 850,
    valorMaoDeObra: 500,
    valorDesconto: 0,
    valorTotal: 1350,
    validadeDias: 15,
    dataValidade: null,
    situacao: 'Emitido',
    possuiAgendamento: false,
    dataEmissao: null,
    criadoPorNome: 'Admin',
    criadoEm: '2026-12-09T12:00:00.000Z',
    atualizadoEm: '2026-12-09T12:00:00.000Z',
    ...overrides,
  };
}

describe('OrcamentoFormPage', () => {
  let fixture: ComponentFixture<OrcamentoFormPage>;
  let component: OrcamentoFormPage;
  let orcamentosApiSpy: jasmine.SpyObj<OrcamentosApi>;
  let calculosApiSpy: jasmine.SpyObj<CalculosApi>;
  let routerSpy: jasmine.SpyObj<Router>;
  let routeStub: {
    snapshot: { queryParamMap: ReturnType<typeof convertToParamMap> };
  };

  beforeEach(async () => {
    orcamentosApiSpy = jasmine.createSpyObj<OrcamentosApi>('OrcamentosApi', [
      'buscar',
      'criar',
      'atualizar',
    ]);
    calculosApiSpy = jasmine.createSpyObj<CalculosApi>('CalculosApi', [
      'listar',
      'buscar',
    ]);
    calculosApiSpy.listar.and.returnValue(
      of({ itens: [], total: 0, limit: SELETOR_LIMITE_PADRAO }),
    );
    routerSpy = jasmine.createSpyObj<Router>('Router', ['navigate']);
    routeStub = {
      snapshot: {
        queryParamMap: convertToParamMap({}),
      },
    };

    await TestBed.configureTestingModule({
      imports: [OrcamentoFormPage],
      providers: [
        { provide: OrcamentosApi, useValue: orcamentosApiSpy },
        { provide: CalculosApi, useValue: calculosApiSpy },
        { provide: Router, useValue: routerSpy },
        { provide: ActivatedRoute, useValue: routeStub },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(OrcamentoFormPage);
    component = fixture.componentInstance;
  });

  it('rotuloCalculo deve priorizar nome quando preenchido', () => {
    const calculo = criarCalculo({
      nome: '  Obra João  ',
      tipoAcabamento: 'PVC Branco',
      areaTotalM2: 20,
      valorEstimadoTotal: 1450,
    });

    const rotulo = component.rotuloCalculo(calculo);

    expect(rotulo).toBe(
      `Obra João · PVC Branco · 20 m² · ${formatCurrency(1450)}`,
    );
    expect(rotulo.replace(/\u00a0/g, ' ')).toBe(
      'Obra João · PVC Branco · 20 m² · R$ 1.450,00',
    );
  });

  it('rotuloCalculo deve incluir acabamento, area, valor e data formatada quando nome for null ou vazio', () => {
    const semNome = criarCalculo({
      nome: null,
      tipoAcabamento: 'PVC Branco',
      areaTotalM2: 20,
      valorEstimadoTotal: 1450,
      dataCalculo: '2026-12-09T12:00:00.000Z',
    });
    const espacos = criarCalculo({
      nome: '   ',
      tipoAcabamento: 'PVC Amadeirado',
      areaTotalM2: 32,
      valorEstimadoTotal: 2500,
      dataCalculo: '2026-12-10T12:00:00.000Z',
    });

    expect(component.rotuloCalculo(semNome)).toBe(
      `PVC Branco · 20 m² · ${formatCurrency(1450)} · ${formatDate(semNome.dataCalculo)}`,
    );
    expect(component.rotuloCalculo(espacos)).toBe(
      `PVC Amadeirado · 32 m² · ${formatCurrency(2500)} · ${formatDate(espacos.dataCalculo)}`,
    );
  });

  it('ngOnInit nao deve chamar calculosApi.listar antecipadamente ao abrir a tela', () => {
    fixture.detectChanges();

    expect(calculosApiSpy.listar).not.toHaveBeenCalled();
  });

  it('deve renderizar rotuloCalculo nas opcoes ao abrir o app-searchable-select de calculo', () => {
    const nomeado = criarCalculo({ id: 'c1', nome: 'Obra João' });
    const anonimo = criarCalculo({ id: 'c2', nome: null });
    calculosApiSpy.listar.and.returnValue(
      of({ itens: [nomeado, anonimo], total: 2, limit: SELETOR_LIMITE_PADRAO }),
    );

    fixture.detectChanges();

    const trigger = fixture.nativeElement.querySelector(
      '#calc',
    ) as HTMLButtonElement;
    trigger.click();
    fixture.detectChanges();

    const options = Array.from(
      fixture.nativeElement.querySelectorAll('[role="listbox"] [role="option"]'),
    ) as HTMLButtonElement[];
    const textos = options.map((opt) => opt.textContent?.trim());

    expect(textos).toContain(component.rotuloCalculo(nomeado));
    expect(textos).toContain(component.rotuloCalculo(anonimo));
  });

  it('ao abrir #calc e digitar Obra apos debounce deve listar com busca e limit 20 e ao selecionar deve buscar calculo e atualizar valorMaoDeObra', fakeAsync(() => {
    const inicial = criarCalculo({
      id: 'c1',
      nome: 'Inicial',
      valorInstalacaoEstimada: 400,
    });
    const obra = criarCalculo({
      id: 'c-obra',
      nome: 'Obra Residencial',
      valorInstalacaoEstimada: 950,
    });
    calculosApiSpy.listar.and.callFake((opts) => {
      if (opts?.busca === 'Obra') {
        return of({ itens: [obra], total: 1, limit: SELETOR_LIMITE_PADRAO });
      }
      return of({ itens: [inicial], total: 1, limit: SELETOR_LIMITE_PADRAO });
    });
    calculosApiSpy.buscar.and.returnValue(of(obra));

    fixture.detectChanges();

    const trigger = fixture.nativeElement.querySelector(
      '#calc',
    ) as HTMLButtonElement;
    trigger.click();
    fixture.detectChanges();

    expect(calculosApiSpy.listar).toHaveBeenCalledWith({
      busca: '',
      limit: SELETOR_LIMITE_PADRAO,
    });

    const inputBusca = fixture.nativeElement.querySelector(
      '.select__panel input',
    ) as HTMLInputElement;
    inputBusca.value = 'Obra';
    inputBusca.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    tick(250);
    fixture.detectChanges();

    expect(calculosApiSpy.listar).toHaveBeenCalledWith({
      busca: 'Obra',
      limit: SELETOR_LIMITE_PADRAO,
    });

    const opcaoObra = fixture.nativeElement.querySelector(
      '[role="listbox"] [role="option"]',
    ) as HTMLButtonElement;
    opcaoObra.click();
    fixture.detectChanges();

    expect(calculosApiSpy.buscar).toHaveBeenCalledWith('c-obra');
    expect(component.form.controls.calculoMateriaisId.value).toBe('c-obra');
    expect(component.form.controls.valorMaoDeObra.value).toBe(950);
  }));

  it('no retorno com queryParam calculoId deve exibir rotuloCalculo em calculoSelecionadoOpcao e no trigger fechado sem chamar listar', () => {
    const calculoAntigo = criarCalculo({
      id: 'calc-antigo',
      nome: 'Obra Antiga',
      valorInstalacaoEstimada: 780,
    });
    routeStub.snapshot.queryParamMap = convertToParamMap({
      calculoId: 'calc-antigo',
    });
    calculosApiSpy.buscar.and.returnValue(of(calculoAntigo));

    fixture.detectChanges();

    expect(calculosApiSpy.listar).not.toHaveBeenCalled();
    expect(calculosApiSpy.buscar).toHaveBeenCalledWith('calc-antigo');
    expect(component.calculoSelecionadoOpcao()).toEqual({
      value: 'calc-antigo',
      label: component.rotuloCalculo(calculoAntigo),
      data: calculoAntigo,
    });

    const trigger = fixture.nativeElement.querySelector(
      '#calc',
    ) as HTMLButtonElement;
    expect(trigger.textContent).toContain(
      component.rotuloCalculo(calculoAntigo),
    );
  });

  it('em modo edicao deve exibir rotuloCalculo em calculoSelecionadoOpcao e no trigger fechado sem chamar listar', () => {
    const calculoAntigo = criarCalculo({
      id: 'calc-antigo',
      nome: 'Obra Existente',
      valorInstalacaoEstimada: 780,
    });
    const orcamento = criarOrcamento({
      id: 'orc-1',
      calculoMateriaisId: 'calc-antigo',
      valorMaoDeObra: 500,
    });
    orcamentosApiSpy.buscar.and.returnValue(of(orcamento));
    calculosApiSpy.buscar.and.returnValue(of(calculoAntigo));

    fixture.componentRef.setInput('id', 'orc-1');
    fixture.detectChanges();

    expect(calculosApiSpy.listar).not.toHaveBeenCalled();
    expect(orcamentosApiSpy.buscar).toHaveBeenCalledWith('orc-1');
    expect(calculosApiSpy.buscar).toHaveBeenCalledWith('calc-antigo');
    expect(component.form.controls.valorMaoDeObra.value).toBe(500);
    expect(component.calculoSelecionadoOpcao()).toEqual({
      value: 'calc-antigo',
      label: component.rotuloCalculo(calculoAntigo),
      data: calculoAntigo,
    });

    const trigger = fixture.nativeElement.querySelector(
      '#calc',
    ) as HTMLButtonElement;
    expect(trigger.textContent).toContain(
      component.rotuloCalculo(calculoAntigo),
    );
  });
});
