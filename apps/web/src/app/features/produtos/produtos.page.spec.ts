import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import {
  ProdutoDto,
  ProdutosApi,
  ProdutosListaDto,
} from './produtos.api';
import { ProdutosPage } from './produtos.page';

function criarProduto(overrides: Partial<ProdutoDto> = {}): ProdutoDto {
  return {
    id: 'prod-1',
    codigo: 'PVC-200',
    nome: 'Régua PVC Branco',
    categoria: 'Forros',
    unidadeMedida: 'barra',
    valorUnitario: 35,
    limiteMinimoEstoque: 30,
    coeficienteConsumo: 0.85,
    papelCalculo: 'REGUA',
    tipoAcabamento: 'PVC Branco',
    descricao: 'Régua 200mm x 6m',
    situacao: 'Ativo',
    saldoEstoque: 50,
    criadoEm: '2026-01-01T00:00:00.000Z',
    atualizadoEm: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function criarLista(
  produtos: ProdutoDto[],
  overrides: Partial<ProdutosListaDto> = {},
): ProdutosListaDto {
  return {
    total: produtos.length,
    page: 1,
    limit: 10,
    totalPages: produtos.length === 0 ? 0 : 1,
    produtos,
    ...overrides,
  };
}

describe('ProdutosPage', () => {
  let fixture: ComponentFixture<ProdutosPage>;
  let component: ProdutosPage;
  let apiSpy: jasmine.SpyObj<ProdutosApi>;

  beforeEach(async () => {
    apiSpy = jasmine.createSpyObj<ProdutosApi>('ProdutosApi', [
      'listar',
      'criar',
      'atualizar',
      'excluir',
    ]);
    apiSpy.listar.and.returnValue(of(criarLista([criarProduto()])));

    await TestBed.configureTestingModule({
      imports: [ProdutosPage],
      providers: [
        { provide: ProdutosApi, useValue: apiSpy },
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

    fixture = TestBed.createComponent(ProdutosPage);
    component = fixture.componentInstance;
  });

  it('deve enviar page 1 e limit 10 no carregamento inicial e page 2 ao chamar irParaPagina(2)', () => {
    apiSpy.listar.and.returnValues(
      of(criarLista([criarProduto({ id: 'p1' })], { total: 11, page: 1, totalPages: 2 })),
      of(criarLista([criarProduto({ id: 'p11' })], { total: 11, page: 2, totalPages: 2 })),
    );

    fixture.detectChanges();

    expect(apiSpy.listar).toHaveBeenCalledWith({
      busca: undefined,
      categoria: undefined,
      situacao: undefined,
      page: 1,
      limit: 10,
    });

    component.irParaPagina(2);
    fixture.detectChanges();

    expect(component.pagina()).toBe(2);
    expect(apiSpy.listar).toHaveBeenCalledWith({
      busca: undefined,
      categoria: undefined,
      situacao: undefined,
      page: 2,
      limit: 10,
    });

    const paginacaoEl = fixture.nativeElement.querySelector('app-pagination');
    expect(paginacaoEl).toBeTruthy();
    expect(paginacaoEl.textContent).toContain('Página 2 de 2');
  });

  it('deve resetar pagina para 1 ao aplicar e limpar filtros estando na pagina 2', () => {
    apiSpy.listar.and.returnValue(
      of(criarLista([criarProduto()], { total: 20, page: 1, totalPages: 2 })),
    );

    fixture.detectChanges();
    component.irParaPagina(2);
    expect(component.pagina()).toBe(2);

    apiSpy.listar.calls.reset();
    component.busca.set('PVC');
    const botoes = Array.from(
      fixture.nativeElement.querySelectorAll('.filters__actions button'),
    ) as HTMLButtonElement[];
    const btnFiltrar = botoes.find((b) => b.textContent?.trim() === 'Filtrar');
    expect(btnFiltrar).toBeTruthy();
    btnFiltrar!.click();
    fixture.detectChanges();

    expect(component.pagina()).toBe(1);
    expect(apiSpy.listar).toHaveBeenCalledWith({
      busca: 'PVC',
      categoria: undefined,
      situacao: undefined,
      page: 1,
      limit: 10,
    });

    component.irParaPagina(2);
    expect(component.pagina()).toBe(2);

    apiSpy.listar.calls.reset();
    const btnLimpar = botoes.find((b) => b.textContent?.trim() === 'Limpar');
    expect(btnLimpar).toBeTruthy();
    btnLimpar!.click();
    fixture.detectChanges();

    expect(component.pagina()).toBe(1);
    expect(component.busca()).toBe('');
    expect(apiSpy.listar).toHaveBeenCalledWith({
      busca: undefined,
      categoria: undefined,
      situacao: undefined,
      page: 1,
      limit: 10,
    });
  });

  it('deve recuar pagina para 1 e recarregar ao excluir o unico item da pagina 2', () => {
    const prodPag1 = criarProduto({ id: 'p1', nome: 'Item 1' });
    const prodPag2 = criarProduto({ id: 'p11', nome: 'Item 11' });

    apiSpy.listar.and.returnValues(
      of(criarLista([prodPag1], { total: 11, page: 1, totalPages: 2 })),
      of(criarLista([prodPag2], { total: 11, page: 2, totalPages: 2 })),
      of(criarLista([], { total: 10, page: 2, totalPages: 1 })),
      of(criarLista([prodPag1], { total: 10, page: 1, totalPages: 1 })),
    );
    apiSpy.excluir.and.returnValue(of(void 0));

    fixture.detectChanges();
    component.irParaPagina(2);
    expect(component.pagina()).toBe(2);

    component.pedirExclusao(prodPag2);
    component.confirmarExclusao();
    fixture.detectChanges();

    expect(apiSpy.excluir).toHaveBeenCalledWith('p11');
    expect(component.pagina()).toBe(1);
    expect(component.total()).toBe(10);
    expect(component.produtos()).toEqual([prodPag1]);
    expect(apiSpy.listar.calls.allArgs().map((args) => args[0].page)).toEqual([
      1, 2, 2, 1,
    ]);
  });

  it('deve enviar limiteMinimoEstoque 15 ao criar novo produto', () => {
    apiSpy.criar.and.returnValue(
      of(criarProduto({ id: 'novo-1', limiteMinimoEstoque: 15 })),
    );

    fixture.detectChanges();
    component.abrirCriar();
    expect(component.form.controls.limiteMinimoEstoque.value).toBe(30);

    component.form.patchValue({
      codigo: 'PERF-01',
      nome: 'Cantoneira Branca',
      categoria: 'Perfis',
      unidadeMedida: 'barra',
      valorUnitario: 18.5,
      limiteMinimoEstoque: 15,
    });

    component.salvar();

    expect(apiSpy.criar).toHaveBeenCalledWith(
      jasmine.objectContaining({
        codigo: 'PERF-01',
        nome: 'Cantoneira Branca',
        limiteMinimoEstoque: 15,
      }),
    );
  });

  it('deve enviar limiteMinimoEstoque 0 sem sobrescrever para valor padrao', () => {
    apiSpy.criar.and.returnValue(
      of(criarProduto({ id: 'novo-0', limiteMinimoEstoque: 0 })),
    );

    fixture.detectChanges();
    component.abrirCriar();

    component.form.patchValue({
      codigo: 'PAR-01',
      nome: 'Parafuso',
      categoria: 'Fixação',
      unidadeMedida: 'cx',
      valorUnitario: 25,
      limiteMinimoEstoque: 0,
    });

    component.salvar();

    expect(apiSpy.criar).toHaveBeenCalledWith(
      jasmine.objectContaining({
        codigo: 'PAR-01',
        limiteMinimoEstoque: 0,
      }),
    );
  });

  it('deve impedir salvar com limiteMinimoEstoque negativo e carregar valor ao editar', () => {
    const existente = criarProduto({ id: 'p-edit', limiteMinimoEstoque: 0 });
    apiSpy.atualizar.and.returnValue(of(existente));

    fixture.detectChanges();
    component.abrirCriar();
    component.form.patchValue({
      codigo: 'NEG-01',
      nome: 'Item Negativo',
      categoria: 'Forros',
      unidadeMedida: 'un',
      valorUnitario: 10,
      limiteMinimoEstoque: -1,
    });

    component.salvar();
    expect(component.form.controls.limiteMinimoEstoque.invalid).toBe(true);
    expect(apiSpy.criar).not.toHaveBeenCalled();

    component.abrirEditar(existente);
    expect(component.form.controls.limiteMinimoEstoque.value).toBe(0);
    component.form.patchValue({ limiteMinimoEstoque: 45 });
    component.salvar();

    expect(apiSpy.atualizar).toHaveBeenCalledWith(
      'p-edit',
      jasmine.objectContaining({
        limiteMinimoEstoque: 45,
      }),
    );
  });
});
