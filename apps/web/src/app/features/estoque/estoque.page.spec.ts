import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { ProdutoDto, ProdutosApi } from '../produtos/produtos.api';
import {
  EstoqueApi,
  EstoqueListaDto,
  MovimentacaoDto,
  MovimentacoesListaDto,
  OpcaoProdutoEstoqueDto,
  SaldoEstoqueDto,
} from './estoque.api';
import { EstoquePage } from './estoque.page';

function criarSaldo(overrides: Partial<SaldoEstoqueDto> = {}): SaldoEstoqueDto {
  return {
    produtoId: 'prod-1',
    codigo: 'PVC-200',
    nome: 'Régua PVC Branco',
    categoria: 'Forros',
    unidadeMedida: 'barra',
    situacao: 'Ativo',
    quantidadeAtual: 25,
    limiteMinimoEstoque: 30,
    lotes: [
      {
        lote: 'Lote A',
        quantidadeAtual: 20,
        atualizadoEm: '2026-12-01T00:00:00.000Z',
      },
      {
        lote: null,
        quantidadeAtual: 5,
        atualizadoEm: '2026-12-01T00:00:00.000Z',
      },
    ],
    statusEstoque: 'Estoque baixo',
    abaixoNivelRecomendado: true,
    atualizadoEm: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

function criarListaEstoque(
  itens: SaldoEstoqueDto[],
  overrides: Partial<EstoqueListaDto> = {},
): EstoqueListaDto {
  return {
    total: itens.length,
    page: 1,
    limit: 10,
    totalPages: itens.length === 0 ? 0 : 1,
    totalEstoqueBaixo: 1,
    itens,
    ...overrides,
  };
}

function criarOpcaoProduto(
  overrides: Partial<OpcaoProdutoEstoqueDto> = {},
): OpcaoProdutoEstoqueDto {
  return {
    produtoId: 'prod-1',
    codigo: 'PVC-200',
    nome: 'Régua PVC Branco',
    unidadeMedida: 'barra',
    situacao: 'Ativo',
    quantidadeAtual: 25,
    ...overrides,
  };
}

function criarProdutoAtivo(overrides: Partial<ProdutoDto> = {}): ProdutoDto {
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
    descricao: null,
    situacao: 'Ativo',
    saldoEstoque: 25,
    criadoEm: '2026-12-01T00:00:00.000Z',
    atualizadoEm: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

function criarMovimentacao(
  overrides: Partial<MovimentacaoDto> = {},
): MovimentacaoDto {
  return {
    id: 'mov-1',
    codigo: 'MOV-001',
    produtoId: 'prod-1',
    produtoCodigo: 'PVC-200',
    produtoNome: 'Régua PVC Branco',
    unidadeMedida: 'barra',
    tipo: 'Saida',
    motivo: 'Uso',
    tipoAjuste: null,
    quantidade: 5,
    saldoAnterior: 30,
    saldoPosterior: 25,
    lote: 'LOTE-01',
    saldoLoteAnterior: 10,
    saldoLotePosterior: 5,
    data: '2026-12-02T12:00:00.000Z',
    observacao: null,
    justificativa: null,
    usuarioResponsavelNome: 'Admin',
    ...overrides,
  };
}

function criarListaMovs(
  movimentacoes: MovimentacaoDto[],
  overrides: Partial<MovimentacoesListaDto> = {},
): MovimentacoesListaDto {
  return {
    total: movimentacoes.length,
    page: 1,
    limit: 10,
    totalPages: movimentacoes.length === 0 ? 0 : 1,
    movimentacoes,
    ...overrides,
  };
}

describe('EstoquePage', () => {
  let fixture: ComponentFixture<EstoquePage>;
  let component: EstoquePage;
  let estoqueApiSpy: jasmine.SpyObj<EstoqueApi>;
  let produtosApiSpy: jasmine.SpyObj<ProdutosApi>;

  beforeEach(async () => {
    estoqueApiSpy = jasmine.createSpyObj<EstoqueApi>('EstoqueApi', [
      'listar',
      'listarOpcoesProdutos',
      'buscarSaldo',
      'movimentacoes',
      'entrada',
      'saida',
      'ajuste',
    ]);
    produtosApiSpy = jasmine.createSpyObj<ProdutosApi>('ProdutosApi', [
      'listarAtivos',
    ]);

    estoqueApiSpy.listar.and.returnValue(of(criarListaEstoque([criarSaldo()])));
    estoqueApiSpy.listarOpcoesProdutos.and.returnValue(
      of([
        criarOpcaoProduto({ produtoId: 'prod-1', nome: 'Régua PVC Branco' }),
        criarOpcaoProduto({
          produtoId: 'prod-pag-2',
          codigo: 'CAN-02',
          nome: 'Cantoneira Página 2',
          quantidadeAtual: 12,
        }),
      ]),
    );
    estoqueApiSpy.buscarSaldo.and.returnValue(of(criarSaldo()));
    estoqueApiSpy.movimentacoes.and.returnValue(
      of(criarListaMovs([criarMovimentacao()])),
    );
    estoqueApiSpy.entrada.and.returnValue(of(criarMovimentacao({ tipo: 'Entrada' })));
    estoqueApiSpy.saida.and.returnValue(of(criarMovimentacao({ tipo: 'Saida' })));
    estoqueApiSpy.ajuste.and.returnValue(of(criarMovimentacao({ tipo: 'Ajuste' })));
    produtosApiSpy.listarAtivos.and.returnValue(of([criarProdutoAtivo()]));

    await TestBed.configureTestingModule({
      imports: [EstoquePage],
      providers: [
        { provide: EstoqueApi, useValue: estoqueApiSpy },
        { provide: ProdutosApi, useValue: produtosApiSpy },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(EstoquePage);
    component = fixture.componentInstance;
  });

  it('deve carregar paginacao inicial, listarOpcoesProdutos e usar opcoesProdutos nos seletores de Saida, Ajuste e Historico', () => {
    fixture.detectChanges();

    expect(estoqueApiSpy.listar).toHaveBeenCalledWith(
      jasmine.objectContaining({ page: 1, limit: 10 }),
    );
    expect(estoqueApiSpy.listarOpcoesProdutos).toHaveBeenCalledTimes(1);
    expect(component.opcoesProdutos().length).toBe(2);

    const textoTabela = fixture.nativeElement.textContent as string;
    expect(textoTabela).toContain('mín. 30 barra');
    expect(textoTabela).toContain('Lote A: 20 barra');
    expect(textoTabela).toContain('Sem lote: 5 barra');

    component.abrir('saida');
    fixture.detectChanges();
    const saidaSelect = fixture.nativeElement.querySelector('#sai-prod') as HTMLSelectElement;
    expect(saidaSelect.textContent).toContain('Cantoneira Página 2');

    component.abrir('ajuste');
    fixture.detectChanges();
    const ajusteSelect = fixture.nativeElement.querySelector('#aj-prod') as HTMLSelectElement;
    expect(ajusteSelect.textContent).toContain('Cantoneira Página 2');

    component.abrir('historico');
    fixture.detectChanges();
    const histSelect = fixture.nativeElement.querySelector('#hi-prod') as HTMLSelectElement;
    expect(histSelect.textContent).toContain('Cantoneira Página 2');
  });

  it('deve resetar pagina para 1 ao chamar filtrarBaixo, buscar e limparFiltros estando na pagina 2', () => {
    estoqueApiSpy.listar.and.returnValue(
      of(criarListaEstoque([criarSaldo()], { total: 15, page: 1, totalPages: 2 })),
    );

    fixture.detectChanges();
    component.irParaPagina(2);
    fixture.detectChanges();

    expect(component.pagina()).toBe(2);
    expect(estoqueApiSpy.listar).toHaveBeenCalledWith(
      jasmine.objectContaining({ page: 2, limit: 10 }),
    );
    expect(fixture.nativeElement.querySelector('app-pagination').textContent).toContain(
      'Página 2 de 2',
    );

    estoqueApiSpy.listar.calls.reset();
    component.filtrarBaixo();
    fixture.detectChanges();

    expect(component.pagina()).toBe(1);
    expect(component.soBaixo()).toBe(true);
    expect(estoqueApiSpy.listar).toHaveBeenCalledWith(
      jasmine.objectContaining({
        estoqueBaixo: true,
        page: 1,
        limit: 10,
      }),
    );

    component.irParaPagina(2);
    expect(component.pagina()).toBe(2);

    estoqueApiSpy.listar.calls.reset();
    component.nome.set('Cantoneira');
    component.buscar();
    fixture.detectChanges();

    expect(component.pagina()).toBe(1);
    expect(estoqueApiSpy.listar).toHaveBeenCalledWith(
      jasmine.objectContaining({
        nome: 'Cantoneira',
        page: 1,
        limit: 10,
      }),
    );

    component.irParaPagina(2);
    expect(component.pagina()).toBe(2);

    const btnLimpar = Array.from(
      fixture.nativeElement.querySelectorAll('.toolbar__actions button'),
    ).find((b) => (b as HTMLElement).textContent?.trim() === 'Limpar filtro') as
      | HTMLButtonElement
      | undefined;
    expect(btnLimpar).toBeTruthy();
    btnLimpar!.click();
    fixture.detectChanges();

    expect(component.pagina()).toBe(1);
    expect(component.soBaixo()).toBe(false);
    expect(component.nome()).toBe('');
  });

  it('deve recuar pagina para 1 quando pagina 2 retornar vazia com total positivo', () => {
    estoqueApiSpy.listar.and.returnValues(
      of(criarListaEstoque([criarSaldo()], { total: 11, page: 1, totalPages: 2 })),
      of(criarListaEstoque([], { total: 10, page: 2, totalPages: 1 })),
      of(criarListaEstoque([criarSaldo()], { total: 10, page: 1, totalPages: 1 })),
    );

    fixture.detectChanges();
    component.irParaPagina(2);
    fixture.detectChanges();

    expect(component.pagina()).toBe(1);
    expect(component.total()).toBe(10);
    expect(estoqueApiSpy.listar.calls.allArgs().map((args) => args[0]?.page)).toEqual([
      1, 2, 1,
    ]);
  });

  it('deve enviar lote na Entrada quando informado e undefined quando vazio, recarregando opcoes', () => {
    fixture.detectChanges();
    component.abrir('entrada');
    component.formEntrada.patchValue({
      produtoId: 'prod-1',
      lote: ' LOTE-NOVO ',
      quantidade: 10,
      motivo: 'Compra',
    });
    component.salvarEntrada();

    expect(estoqueApiSpy.entrada).toHaveBeenCalledWith(
      jasmine.objectContaining({
        produtoId: 'prod-1',
        lote: 'LOTE-NOVO',
        quantidade: 10,
      }),
    );
    expect(estoqueApiSpy.listarOpcoesProdutos).toHaveBeenCalledTimes(2);

    component.abrir('entrada');
    component.formEntrada.patchValue({
      produtoId: 'prod-1',
      lote: '   ',
      quantidade: 5,
    });
    component.salvarEntrada();

    expect(estoqueApiSpy.entrada).toHaveBeenCalledWith(
      jasmine.objectContaining({
        produtoId: 'prod-1',
        lote: undefined,
        quantidade: 5,
      }),
    );
  });

  it('deve carregar lotes via buscarSaldo ao selecionar produto na Saida, usar saldo do lote selecionado e bloquear saida acima do lote', () => {
    estoqueApiSpy.buscarSaldo.and.returnValue(
      of(
        criarSaldo({
          produtoId: 'prod-1',
          quantidadeAtual: 25,
          lotes: [
            {
              lote: 'LOTE-01',
              quantidadeAtual: 15,
              atualizadoEm: '2026-12-01T00:00:00.000Z',
            },
            {
              lote: null,
              quantidadeAtual: 10,
              atualizadoEm: '2026-12-01T00:00:00.000Z',
            },
          ],
        }),
      ),
    );

    fixture.detectChanges();
    component.abrir('saida');
    fixture.detectChanges();

    component.formSaida.controls.produtoId.setValue('prod-1');
    fixture.detectChanges();

    expect(estoqueApiSpy.buscarSaldo).toHaveBeenCalledWith('prod-1');
    expect(component.lotesProdutoSelecionado().length).toBe(2);

    component.formSaida.controls.lote.setValue('LOTE-01');
    fixture.detectChanges();
    expect(component.saldoSaida()).toBe(15);

    component.formSaida.patchValue({ quantidade: 16 });
    component.salvarSaida();
    expect(estoqueApiSpy.saida).not.toHaveBeenCalled();
    expect(component.erroForm()).toBeTruthy();

    component.formSaida.controls.lote.setValue('');
    fixture.detectChanges();
    expect(component.saldoSaida()).toBe(10);

    component.formSaida.patchValue({ quantidade: 8 });
    component.salvarSaida();
    expect(estoqueApiSpy.saida).toHaveBeenCalledWith(
      jasmine.objectContaining({
        produtoId: 'prod-1',
        lote: undefined,
        quantidade: 8,
      }),
    );
    expect(estoqueApiSpy.listarOpcoesProdutos).toHaveBeenCalledTimes(2);
  });

  it('deve auto-selecionar o unico lote disponivel na Saida (nomeado ou Sem lote)', () => {
    estoqueApiSpy.buscarSaldo.and.returnValues(
      of(
        criarSaldo({
          produtoId: 'prod-1',
          quantidadeAtual: 12,
          lotes: [
            {
              lote: 'LOTE-UNICO',
              quantidadeAtual: 12,
              atualizadoEm: '2026-12-01T00:00:00.000Z',
            },
          ],
        }),
      ),
      of(
        criarSaldo({
          produtoId: 'prod-pag-2',
          quantidadeAtual: 7,
          lotes: [
            {
              lote: null,
              quantidadeAtual: 7,
              atualizadoEm: '2026-12-01T00:00:00.000Z',
            },
          ],
        }),
      ),
    );

    fixture.detectChanges();
    component.abrir('saida');
    component.formSaida.controls.produtoId.setValue('prod-1');
    fixture.detectChanges();

    expect(component.formSaida.controls.lote.value).toBe('LOTE-UNICO');
    expect(component.saldoSaida()).toBe(12);

    component.formSaida.controls.produtoId.setValue('prod-pag-2');
    fixture.detectChanges();

    expect(component.formSaida.controls.lote.value).toBe('');
    expect(component.saldoSaida()).toBe(7);
  });

  it('deve bloquear reducao de ajuste acima do saldo do lote e pre-preencher lote e movimentacaoOrigemId em ajustarDeHistorico', () => {
    estoqueApiSpy.buscarSaldo.and.returnValue(
      of(
        criarSaldo({
          produtoId: 'prod-1',
          quantidadeAtual: 20,
          lotes: [
            {
              lote: 'LOTE-A',
              quantidadeAtual: 6,
              atualizadoEm: '2026-12-01T00:00:00.000Z',
            },
            {
              lote: 'LOTE-B',
              quantidadeAtual: 14,
              atualizadoEm: '2026-12-01T00:00:00.000Z',
            },
          ],
        }),
      ),
    );

    fixture.detectChanges();
    component.abrir('ajuste');
    component.formAjuste.patchValue({
      produtoId: 'prod-1',
      tipoAjuste: 'Reduzir',
    });
    fixture.detectChanges();

    component.formAjuste.patchValue({
      lote: 'LOTE-A',
      quantidade: 7,
      justificativa: 'Avaria',
    });
    component.salvarAjuste();
    expect(estoqueApiSpy.ajuste).not.toHaveBeenCalled();
    expect(component.erroForm()).toBeTruthy();

    const mov = criarMovimentacao({
      id: 'mov-origem-9',
      produtoId: 'prod-1',
      lote: 'LOTE-B',
    });
    component.ajustarDeHistorico(mov);
    fixture.detectChanges();

    expect(component.dialog()).toBe('ajuste');
    expect(component.formAjuste.controls.lote.value).toBe('LOTE-B');

    component.formAjuste.patchValue({
      quantidade: 3,
      justificativa: 'Correção de lançamento',
    });
    component.salvarAjuste();

    expect(estoqueApiSpy.ajuste).toHaveBeenCalledWith(
      jasmine.objectContaining({
        produtoId: 'prod-1',
        lote: 'LOTE-B',
        movimentacaoOrigemId: 'mov-origem-9',
        quantidade: 3,
      }),
    );
  });

  it('deve limpar movimentacaoOrigemId ao trocar de produto apos ajustarDeHistorico', () => {
    estoqueApiSpy.buscarSaldo.and.returnValue(
      of(
        criarSaldo({
          produtoId: 'prod-pag-2',
          quantidadeAtual: 12,
          lotes: [
            {
              lote: 'LOTE-P2',
              quantidadeAtual: 12,
              atualizadoEm: '2026-12-01T00:00:00.000Z',
            },
          ],
        }),
      ),
    );

    fixture.detectChanges();
    component.ajustarDeHistorico(
      criarMovimentacao({
        id: 'mov-origem-9',
        produtoId: 'prod-1',
        lote: 'LOTE-01',
      }),
    );
    fixture.detectChanges();

    expect(component.movimentacaoOrigemId()).toBe('mov-origem-9');

    component.formAjuste.controls.produtoId.setValue('prod-pag-2');
    fixture.detectChanges();

    expect(component.movimentacaoOrigemId()).toBeNull();
    expect(estoqueApiSpy.buscarSaldo).toHaveBeenCalledWith('prod-pag-2');

    component.formAjuste.patchValue({
      quantidade: 2,
      justificativa: 'Ajuste em outro produto',
    });
    component.salvarAjuste();

    expect(estoqueApiSpy.ajuste).toHaveBeenCalledWith(
      jasmine.objectContaining({
        produtoId: 'prod-pag-2',
        lote: undefined,
        movimentacaoOrigemId: undefined,
        quantidade: 2,
      }),
    );
  });

  it('deve enviar lote vazio explicito ao escolher Sem lote apos ajustarDeHistorico com lote nomeado', () => {
    estoqueApiSpy.buscarSaldo.and.returnValue(
      of(
        criarSaldo({
          produtoId: 'prod-1',
          quantidadeAtual: 15,
          lotes: [
            {
              lote: 'LOTE-01',
              quantidadeAtual: 10,
              atualizadoEm: '2026-12-01T00:00:00.000Z',
            },
            {
              lote: null,
              quantidadeAtual: 5,
              atualizadoEm: '2026-12-01T00:00:00.000Z',
            },
          ],
        }),
      ),
    );

    fixture.detectChanges();
    const mov = criarMovimentacao({
      id: 'mov-origem-10',
      produtoId: 'prod-1',
      lote: 'LOTE-01',
    });

    component.ajustarDeHistorico(mov);
    fixture.detectChanges();
    component.formAjuste.patchValue({
      lote: '',
      quantidade: 2,
      justificativa: 'Acréscimo sem lote',
    });
    component.salvarAjuste();

    expect(estoqueApiSpy.ajuste).toHaveBeenCalledWith(
      jasmine.objectContaining({
        produtoId: 'prod-1',
        tipoAjuste: 'Acrescentar',
        lote: '',
        movimentacaoOrigemId: 'mov-origem-10',
        quantidade: 2,
      }),
    );

    estoqueApiSpy.ajuste.calls.reset();
    component.ajustarDeHistorico(mov);
    fixture.detectChanges();

    component.formAjuste.patchValue({ tipoAjuste: 'Reduzir' });
    fixture.detectChanges();
    component.formAjuste.patchValue({
      lote: '',
      quantidade: 4,
      justificativa: 'Redução sem lote',
    });
    fixture.detectChanges();

    expect(component.saldoAjusteReducao()).toBe(5);
    component.salvarAjuste();

    expect(estoqueApiSpy.ajuste).toHaveBeenCalledWith(
      jasmine.objectContaining({
        produtoId: 'prod-1',
        tipoAjuste: 'Reduzir',
        lote: '',
        movimentacaoOrigemId: 'mov-origem-10',
        quantidade: 4,
      }),
    );
  });

  it('deve paginar e filtrar por lote no Historico e formatar saldoAposTexto corretamente', () => {
    const movComLote = criarMovimentacao({
      id: 'm1',
      lote: 'LOTE-01',
      saldoLotePosterior: 5,
      saldoPosterior: 25,
    });
    const movLegado = criarMovimentacao({
      id: 'm2',
      lote: null,
      saldoLotePosterior: null,
      saldoPosterior: 25,
    });
    const movZero = criarMovimentacao({
      id: 'm3',
      lote: 'LOTE-02',
      saldoLotePosterior: 0,
      saldoPosterior: 20,
    });
    estoqueApiSpy.movimentacoes.and.returnValue(
      of(
        criarListaMovs([movComLote, movLegado], {
          total: 15,
          page: 1,
          totalPages: 2,
        }),
      ),
    );

    fixture.detectChanges();
    expect(component.saldoAposTexto(movComLote)).toBe('5 (total: 25)');
    expect(component.saldoAposTexto(movZero)).toBe('0 (total: 20)');
    expect(component.saldoAposTexto(movLegado)).toBe('25');

    component.abrir('historico');
    fixture.detectChanges();

    expect(estoqueApiSpy.movimentacoes).toHaveBeenCalledWith(
      jasmine.objectContaining({ page: 1, limit: 10 }),
    );
    const html = fixture.nativeElement.textContent as string;
    expect(html).toContain('LOTE-01');
    expect(html).toContain('Sem lote');
    expect(html).toContain('5 (total: 25)');

    component.irParaPaginaHistorico(2);
    expect(component.histPagina()).toBe(2);
    expect(estoqueApiSpy.movimentacoes).toHaveBeenCalledWith(
      jasmine.objectContaining({ page: 2, limit: 10 }),
    );

    estoqueApiSpy.movimentacoes.calls.reset();
    component.histFiltro.patchValue({ lote: 'LOTE-01' });
    component.filtrarHistorico();
    fixture.detectChanges();

    expect(component.histPagina()).toBe(1);
    expect(estoqueApiSpy.movimentacoes).toHaveBeenCalledWith(
      jasmine.objectContaining({
        lote: 'LOTE-01',
        page: 1,
        limit: 10,
      }),
    );

    component.irParaPaginaHistorico(2);
    estoqueApiSpy.movimentacoes.calls.reset();
    component.limparHistorico();
    expect(component.histPagina()).toBe(1);
    expect(estoqueApiSpy.movimentacoes).toHaveBeenCalledWith(
      jasmine.objectContaining({
        lote: undefined,
        page: 1,
        limit: 10,
      }),
    );
  });

  it('deve ignorar resposta atrasada (next e error) de buscarSaldo da Saida apos trocar para Ajuste', () => {
    const saldoSaida$ = new Subject<SaldoEstoqueDto>();
    const saldoAjuste$ = new Subject<SaldoEstoqueDto>();
    estoqueApiSpy.buscarSaldo.and.callFake((id: string) =>
      id === 'prod-1' ? saldoSaida$.asObservable() : saldoAjuste$.asObservable(),
    );

    fixture.detectChanges();
    component.abrir('saida');
    component.formSaida.controls.produtoId.setValue('prod-1');

    component.abrir('ajuste');
    component.formAjuste.controls.produtoId.setValue('prod-pag-2');
    saldoAjuste$.next(
      criarSaldo({
        produtoId: 'prod-pag-2',
        unidadeMedida: 'm2',
        lotes: [
          {
            lote: 'LOTE-AJ',
            quantidadeAtual: 9,
            atualizadoEm: '2026-12-01T00:00:00.000Z',
          },
        ],
      }),
    );

    saldoSaida$.next(
      criarSaldo({
        produtoId: 'prod-1',
        unidadeMedida: 'cx',
        lotes: [
          {
            lote: 'LOTE-SAI',
            quantidadeAtual: 4,
            atualizadoEm: '2026-12-01T00:00:00.000Z',
          },
        ],
      }),
    );

    expect(component.lotesProdutoSelecionado().map((l) => l.lote)).toEqual(['LOTE-AJ']);
    expect(component.unidadeProdutoSelecionado()).toBe('m2');
    expect(component.erroForm()).toBeNull();

    const saldoSaidaErro$ = new Subject<SaldoEstoqueDto>();
    estoqueApiSpy.buscarSaldo.and.callFake((id: string) =>
      id === 'prod-1'
        ? saldoSaidaErro$.asObservable()
        : of(
            criarSaldo({
              produtoId: 'prod-pag-2',
              unidadeMedida: 'm2',
              lotes: [
                {
                  lote: 'LOTE-AJ',
                  quantidadeAtual: 9,
                  atualizadoEm: '2026-12-01T00:00:00.000Z',
                },
              ],
            }),
          ),
    );

    component.abrir('saida');
    component.formSaida.controls.produtoId.setValue('prod-1');

    component.abrir('ajuste');
    component.formAjuste.controls.produtoId.setValue('prod-pag-2');

    saldoSaidaErro$.error(
      new HttpErrorResponse({
        status: 500,
        error: { message: 'Erro atrasado na saída' },
      }),
    );

    expect(component.lotesProdutoSelecionado().map((l) => l.lote)).toEqual(['LOTE-AJ']);
    expect(component.unidadeProdutoSelecionado()).toBe('m2');
    expect(component.erroForm()).toBeNull();
  });

  it('deve preencher erro quando listarOpcoesProdutos falhar e tentar recarregar ao abrir modal com opcoes vazias', () => {
    estoqueApiSpy.listarOpcoesProdutos.and.returnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 500,
            error: { message: 'Falha ao carregar opções de produtos' },
          }),
      ),
    );

    fixture.detectChanges();

    expect(component.erro()).toBe('Falha ao carregar opções de produtos');
    expect(component.opcoesProdutos()).toEqual([]);

    estoqueApiSpy.listarOpcoesProdutos.and.returnValue(
      of([criarOpcaoProduto({ produtoId: 'prod-1', nome: 'Régua PVC Branco' })]),
    );
    component.abrir('saida');
    expect(estoqueApiSpy.listarOpcoesProdutos).toHaveBeenCalledTimes(2);
    expect(component.opcoesProdutos().length).toBe(1);
  });

  it('deve preservar selecao Sem lote ao alternar Acrescentar para Reduzir apos ajustarDeHistorico', () => {
    estoqueApiSpy.buscarSaldo.and.returnValue(
      of(
        criarSaldo({
          produtoId: 'prod-1',
          quantidadeAtual: 15,
          lotes: [
            {
              lote: 'LOTE-01',
              quantidadeAtual: 10,
              atualizadoEm: '2026-12-01T00:00:00.000Z',
            },
            {
              lote: null,
              quantidadeAtual: 5,
              atualizadoEm: '2026-12-01T00:00:00.000Z',
            },
          ],
        }),
      ),
    );

    fixture.detectChanges();
    component.ajustarDeHistorico(
      criarMovimentacao({
        id: 'mov-sem-lote',
        produtoId: 'prod-1',
        lote: null,
      }),
    );
    fixture.detectChanges();

    component.formAjuste.patchValue({ tipoAjuste: 'Reduzir' });
    fixture.detectChanges();

    expect(component.formAjuste.controls.lote.value).toBe('');
    expect(component.saldoAjusteReducao()).toBe(5);
  });
});
