import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of } from 'rxjs';
import { CalculoDto, CalculosApi, OpcoesCalculadoraDto } from './calculos.api';
import { CalculadoraPage } from './calculadora.page';

function criarOpcoes(): OpcoesCalculadoraDto {
  return {
    tiposAcabamento: ['PVC Branco', 'PVC Amadeirado'],
    margensPerdaPercentual: [5, 10, 15],
    valorInstalacaoPorM2: 35,
  };
}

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
    itens: [
      {
        produtoId: 'prod-1',
        produtoCodigo: 'PVC-200',
        descricao: 'Régua PVC Branco',
        papelCalculo: 'REGUA',
        quantidade: 12,
        unidade: 'barra',
        valorUnitarioEstimado: 50,
        valorTotal: 600,
      },
    ],
    valorMateriais: 600,
    valorInstalacaoEstimada: 700,
    valorEstimadoTotal: 1300,
    tipoServico: 'Instalação',
    descricaoAmbientes: '1 cômodo (20 m²)',
    dataCalculo: '2026-12-09T10:00:00.000Z',
    ...overrides,
  };
}

describe('CalculadoraPage', () => {
  let fixture: ComponentFixture<CalculadoraPage>;
  let component: CalculadoraPage;
  let apiSpy: jasmine.SpyObj<CalculosApi>;
  let routerSpy: jasmine.SpyObj<Router>;

  beforeEach(async () => {
    apiSpy = jasmine.createSpyObj<CalculosApi>('CalculosApi', [
      'opcoes',
      'listar',
      'buscar',
      'manual',
      'interpretar',
      'recalcular',
    ]);
    apiSpy.opcoes.and.returnValue(of(criarOpcoes()));
    routerSpy = jasmine.createSpyObj<Router>('Router', ['navigate']);

    await TestBed.configureTestingModule({
      imports: [CalculadoraPage],
      providers: [
        { provide: CalculosApi, useValue: apiSpy },
        { provide: Router, useValue: routerSpy },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CalculadoraPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('deve enviar nome no calculo manual e exibir o nome no painel de estimativa', () => {
    const retorno = criarCalculo({ nome: 'Casa João - Sala' });
    apiSpy.manual.and.returnValue(of(retorno));

    component.formManual.patchValue({
      nome: 'Casa João - Sala',
      larguraM: 4,
      comprimentoM: 5,
      tipoAcabamento: 'PVC Branco',
      margemPerdaPercentual: 10,
    });

    component.calcularManual();
    fixture.detectChanges();

    expect(apiSpy.manual).toHaveBeenCalledWith({
      larguraM: 4,
      comprimentoM: 5,
      tipoAcabamento: 'PVC Branco',
      margemPerdaPercentual: 10,
      nomeAmbiente: undefined,
      nome: 'Casa João - Sala',
    });

    const estimateEl: HTMLElement | null =
      fixture.nativeElement.querySelector('aside.estimate');
    expect(estimateEl?.textContent).toContain('Casa João - Sala');
  });

  it('deve enviar nome na interpretacao por IA', () => {
    const retorno = criarCalculo({
      id: 'calc-ia-1',
      nome: 'Apto Maria',
      origem: 'IA',
    });
    apiSpy.interpretar.and.returnValue(of(retorno));

    component.modo.set('texto');
    fixture.detectChanges();

    component.formTexto.patchValue({
      nome: 'Apto Maria',
      textoLivre: '2 quartos 3x4',
      tipoAcabamento: 'PVC Branco',
      margemPerdaPercentual: 10,
    });

    component.interpretar();
    fixture.detectChanges();

    expect(apiSpy.interpretar).toHaveBeenCalledWith({
      textoLivre: '2 quartos 3x4',
      tipoAcabamento: 'PVC Branco',
      margemPerdaPercentual: 10,
      nome: 'Apto Maria',
    });

    const estimateEl: HTMLElement | null =
      fixture.nativeElement.querySelector('aside.estimate');
    expect(estimateEl?.textContent).toContain('Apto Maria');
  });

  it('deve enviar o nome atual da aba ativa ao recalcular, inclusive string vazia para limpar', () => {
    const inicial = criarCalculo({ id: 'calc-rec', nome: 'Casa João - Sala' });
    const atualizado = criarCalculo({
      id: 'calc-rec',
      nome: 'Casa João - Atualizada',
      margemPerdaPercentual: 15,
    });
    const limpo = criarCalculo({ id: 'calc-rec', nome: null });

    apiSpy.manual.and.returnValue(of(inicial));
    apiSpy.recalcular.and.returnValues(of(atualizado), of(limpo));

    component.formManual.patchValue({
      nome: 'Casa João - Sala',
      larguraM: 4,
      comprimentoM: 5,
      tipoAcabamento: 'PVC Branco',
      margemPerdaPercentual: 10,
    });
    component.calcularManual();

    component.formManual.patchValue({
      nome: '  Casa João - Atualizada  ',
      margemPerdaPercentual: 15,
    });
    component.recalcular();

    expect(apiSpy.recalcular).toHaveBeenCalledWith('calc-rec', {
      tipoAcabamento: 'PVC Branco',
      margemPerdaPercentual: 15,
      nome: 'Casa João - Atualizada',
    });

    component.formManual.patchValue({ nome: '   ' });
    component.recalcular();

    expect(apiSpy.recalcular).toHaveBeenCalledWith('calc-rec', {
      tipoAcabamento: 'PVC Branco',
      margemPerdaPercentual: 15,
      nome: '',
    });
  });

  it('deve enviar o nome da aba IA ao recalcular no modo texto', () => {
    const inicial = criarCalculo({ id: 'calc-ia-rec', nome: 'Apto Maria', origem: 'IA' });
    const atualizado = criarCalculo({
      id: 'calc-ia-rec',
      nome: 'Apto Maria - Rev 2',
      origem: 'IA',
    });

    apiSpy.interpretar.and.returnValue(of(inicial));
    apiSpy.recalcular.and.returnValue(of(atualizado));

    component.modo.set('texto');
    component.formTexto.patchValue({
      nome: 'Apto Maria',
      textoLivre: '1 sala 4x5',
      tipoAcabamento: 'PVC Branco',
      margemPerdaPercentual: 10,
    });
    component.interpretar();

    component.formTexto.patchValue({ nome: 'Apto Maria - Rev 2' });
    component.recalcular();

    expect(apiSpy.recalcular).toHaveBeenCalledWith('calc-ia-rec', {
      tipoAcabamento: 'PVC Branco',
      margemPerdaPercentual: 10,
      nome: 'Apto Maria - Rev 2',
    });
  });

  it('deve validar limite maximo de 120 caracteres para nome em ambas as abas', () => {
    const nomeLongo = 'a'.repeat(121);

    component.formManual.patchValue({
      nome: nomeLongo,
      larguraM: 4,
      comprimentoM: 5,
    });
    component.calcularManual();
    expect(component.formManual.controls.nome.hasError('maxlength')).toBe(true);
    expect(apiSpy.manual).not.toHaveBeenCalled();

    component.modo.set('texto');
    component.formTexto.patchValue({
      nome: nomeLongo,
      textoLivre: '1 sala 4x5',
    });
    component.interpretar();
    expect(component.formTexto.controls.nome.hasError('maxlength')).toBe(true);
    expect(apiSpy.interpretar).not.toHaveBeenCalled();
  });
});
