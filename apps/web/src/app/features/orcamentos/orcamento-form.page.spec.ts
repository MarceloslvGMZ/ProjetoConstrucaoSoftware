import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { formatCurrency, formatDate } from '../../core/format';
import { CalculoDto, CalculosApi } from '../calculadora/calculos.api';
import { OrcamentoFormPage } from './orcamento-form.page';
import { OrcamentosApi } from './orcamentos.api';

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

describe('OrcamentoFormPage', () => {
  let fixture: ComponentFixture<OrcamentoFormPage>;
  let component: OrcamentoFormPage;
  let orcamentosApiSpy: jasmine.SpyObj<OrcamentosApi>;
  let calculosApiSpy: jasmine.SpyObj<CalculosApi>;
  let routerSpy: jasmine.SpyObj<Router>;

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
    calculosApiSpy.listar.and.returnValue(of([]));
    routerSpy = jasmine.createSpyObj<Router>('Router', ['navigate']);

    await TestBed.configureTestingModule({
      imports: [OrcamentoFormPage],
      providers: [
        { provide: OrcamentosApi, useValue: orcamentosApiSpy },
        { provide: CalculosApi, useValue: calculosApiSpy },
        { provide: Router, useValue: routerSpy },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap({}),
            },
          },
        },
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

  it('deve renderizar rotuloCalculo nas opcoes do seletor de calculo', () => {
    const nomeado = criarCalculo({ id: 'c1', nome: 'Obra João' });
    const anonimo = criarCalculo({ id: 'c2', nome: null });
    calculosApiSpy.listar.and.returnValue(of([nomeado, anonimo]));

    fixture.detectChanges();

    const options = Array.from(
      fixture.nativeElement.querySelectorAll('#calc option'),
    ) as HTMLOptionElement[];
    const textos = options.map((opt) => opt.textContent?.trim());

    expect(textos).toContain(component.rotuloCalculo(nomeado));
    expect(textos).toContain(component.rotuloCalculo(anonimo));
  });
});
