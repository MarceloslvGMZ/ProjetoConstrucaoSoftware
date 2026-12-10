import { HttpParams } from '@angular/common/http';
import { Component, signal } from '@angular/core';
import {
  ComponentFixture,
  TestBed,
  fakeAsync,
  tick,
} from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Observable, Subject, of, throwError } from 'rxjs';
import {
  SearchableSelect,
  SearchableSelectOption,
  SearchableSelectResult,
} from './searchable-select';
import { SELETOR_LIMITE_PADRAO, aplicarParamsSeletor } from './seletor-api';

interface ItemTeste {
  id: string;
  codigo: string;
}

@Component({
  standalone: true,
  imports: [ReactiveFormsModule, SearchableSelect],
  template: `
    <div [class.field--invalid]="invalid()">
      <app-searchable-select
        [inputId]="inputId()"
        [formControl]="control"
        [placeholder]="placeholder()"
        [searchPlaceholder]="searchPlaceholder()"
        [allowClear]="allowClear()"
        [clearLabel]="clearLabel()"
        [selectedOption]="selectedOption()"
        [loadOptions]="loadOptions()"
        [debounceMs]="debounceMs()"
        [emptyText]="emptyText()"
        [noResultsText]="noResultsText()"
        (selectionChange)="onSelectionChange($event)"
      />
    </div>
  `,
})
class HostSearchableSelect {
  readonly control = new FormControl<string>('', { nonNullable: true });
  readonly inputId = signal('campo-teste');
  readonly placeholder = signal('Selecione');
  readonly searchPlaceholder = signal('Buscar…');
  readonly allowClear = signal(false);
  readonly clearLabel = signal('Limpar');
  readonly selectedOption = signal<SearchableSelectOption<ItemTeste> | null>(
    null,
  );
  readonly debounceMs = signal(250);
  readonly emptyText = signal('Nenhum item disponível');
  readonly noResultsText = signal('Nenhum resultado encontrado');
  readonly invalid = signal(false);
  readonly loadOptions = signal<
    (termo: string) => Observable<SearchableSelectResult<ItemTeste>>
  >(() => of({ items: [], total: 0 }));

  ultimoSelecionado: SearchableSelectOption<ItemTeste> | null | undefined =
    undefined;
  emissoesSelectionChange: Array<SearchableSelectOption<ItemTeste> | null> = [];

  onSelectionChange(opt: SearchableSelectOption<ItemTeste> | null): void {
    this.ultimoSelecionado = opt;
    this.emissoesSelectionChange.push(opt);
  }
}

function criarOpcoes(
  quantidade: number,
  prefixo = 'Item',
): SearchableSelectOption<ItemTeste>[] {
  return Array.from({ length: quantidade }, (_, i) => {
    const numero = i + 1;
    return {
      value: `id-${numero}`,
      label: `${prefixo} ${numero}`,
      sublabel: `COD-${numero}`,
      data: { id: `id-${numero}`, codigo: `COD-${numero}` },
    };
  });
}

describe('seletor-api', () => {
  it('aplicarParamsSeletor deve aplicar limit padrao 20 e enviar busca aparada apenas quando nao vazia', () => {
    const padrao = aplicarParamsSeletor(new HttpParams());
    expect(padrao.get('limit')).toBe(String(SELETOR_LIMITE_PADRAO));
    expect(padrao.has('busca')).toBeFalse();

    const espacos = aplicarParamsSeletor(new HttpParams(), { busca: '   ' });
    expect(espacos.get('limit')).toBe('20');
    expect(espacos.has('busca')).toBeFalse();

    const filtrado = aplicarParamsSeletor(new HttpParams(), {
      busca: '  pvc branco  ',
      limit: 15,
    });
    expect(filtrado.get('busca')).toBe('pvc branco');
    expect(filtrado.get('limit')).toBe('15');
  });
});

describe('SearchableSelect', () => {
  let fixture: ComponentFixture<HostSearchableSelect>;
  let host: HostSearchableSelect;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HostSearchableSelect],
    }).compileComponents();

    fixture = TestBed.createComponent(HostSearchableSelect);
    host = fixture.componentInstance;
  });

  function obterTrigger(): HTMLButtonElement {
    const el = fixture.nativeElement.querySelector(
      'button[role="combobox"]',
    ) as HTMLButtonElement | null;
    expect(el).withContext('botão trigger combobox não encontrado').not.toBeNull();
    return el!;
  }

  function obterPainel(): HTMLElement | null {
    return fixture.nativeElement.querySelector('.select__panel');
  }

  function obterInputBusca(): HTMLInputElement {
    const el = fixture.nativeElement.querySelector(
      '.select__panel input',
    ) as HTMLInputElement | null;
    expect(el).withContext('input de busca não encontrado').not.toBeNull();
    return el!;
  }

  function obterOpcoes(): HTMLButtonElement[] {
    return Array.from(
      fixture.nativeElement.querySelectorAll(
        '[role="listbox"] [role="option"]',
      ),
    );
  }

  it('1. abertura sob demanda deve chamar loadOptions("") uma vez, focar input de busca e exibir rodape de limite', () => {
    const opcoes20 = criarOpcoes(20);
    const loadSpy = jasmine
      .createSpy('loadOptions')
      .and.returnValue(of({ items: opcoes20, total: 85 }));
    host.loadOptions.set(loadSpy);

    fixture.detectChanges();

    expect(loadSpy).not.toHaveBeenCalled();
    expect(obterPainel()).toBeNull();

    const trigger = obterTrigger();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');

    trigger.click();
    fixture.detectChanges();

    expect(loadSpy).toHaveBeenCalledTimes(1);
    expect(loadSpy).toHaveBeenCalledWith('');
    expect(trigger.getAttribute('aria-expanded')).toBe('true');

    const inputBusca = obterInputBusca();
    expect(document.activeElement).toBe(inputBusca);
    expect(obterOpcoes().length).toBe(20);
    expect(obterPainel()?.textContent).toContain(
      'Mostrando 20 de 85 — digite para filtrar',
    );
  });

  it('2. debounce de 250ms e switchMap devem impedir que resposta lenta antiga sobrescreva termo mais recente', fakeAsync(() => {
    const reqP$ = new Subject<SearchableSelectResult<ItemTeste>>();
    const reqPvc$ = new Subject<SearchableSelectResult<ItemTeste>>();

    const loadSpy = jasmine
      .createSpy('loadOptions')
      .and.callFake((termo: string) => {
        if (termo === '') {
          return of({ items: criarOpcoes(2, 'Inicial'), total: 2 });
        }
        if (termo === 'p') {
          return reqP$.asObservable();
        }
        if (termo === 'pvc') {
          return reqPvc$.asObservable();
        }
        return of({ items: [], total: 0 });
      });
    host.loadOptions.set(loadSpy);

    fixture.detectChanges();
    obterTrigger().click();
    fixture.detectChanges();

    expect(loadSpy).toHaveBeenCalledWith('');

    const inputBusca = obterInputBusca();
    inputBusca.value = 'p';
    inputBusca.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    tick(249);
    expect(loadSpy).not.toHaveBeenCalledWith('p');

    tick(1);
    fixture.detectChanges();
    expect(loadSpy).toHaveBeenCalledWith('p');

    inputBusca.value = 'pvc';
    inputBusca.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    tick(250);
    fixture.detectChanges();
    expect(loadSpy).toHaveBeenCalledWith('pvc');

    reqPvc$.next({
      items: [{ value: 'pvc-1', label: 'PVC', data: { id: 'pvc-1', codigo: 'PVC' } }],
      total: 1,
    });
    fixture.detectChanges();

    let textos = obterOpcoes().map((b) => b.textContent?.trim());
    expect(textos).toEqual(['PVC']);

    reqP$.next({
      items: [
        {
          value: 'antigo-1',
          label: 'Antigo',
          data: { id: 'antigo-1', codigo: 'ANT' },
        },
      ],
      total: 1,
    });
    fixture.detectChanges();

    textos = obterOpcoes().map((b) => b.textContent?.trim());
    expect(textos).toEqual(['PVC']);
  }));

  it('3. valor pre-selecionado via [selectedOption] deve exibir rotulo sem chamar loadOptions e writeValue("") deve limpar rotulo local', () => {
    const loadSpy = jasmine
      .createSpy('loadOptions')
      .and.returnValue(of({ items: criarOpcoes(2), total: 2 }));
    host.loadOptions.set(loadSpy);
    host.control.setValue('id-99');
    host.selectedOption.set({
      value: 'id-99',
      label: 'Cálculo Antigo',
      data: { id: 'id-99', codigo: 'C-99' },
    });

    fixture.detectChanges();

    const trigger = obterTrigger();
    expect(trigger.textContent).toContain('Cálculo Antigo');
    expect(loadSpy).not.toHaveBeenCalled();

    // Seleciona localmente outra opção e depois reseta o FormControl para ''
    trigger.click();
    fixture.detectChanges();
    obterOpcoes()[0].click();
    fixture.detectChanges();
    expect(trigger.textContent).toContain('Item 1');

    host.selectedOption.set(null);
    host.control.setValue('');
    fixture.detectChanges();

    expect(trigger.textContent).toContain('Selecione');
    expect(trigger.textContent).not.toContain('Item 1');

    // Mesmo com UUID sem selectedOption correspondente, nunca exibe UUID cru
    host.control.setValue('uuid-nao-carregado');
    fixture.detectChanges();
    expect(trigger.textContent).toContain('Selecione');
    expect(trigger.textContent).not.toContain('uuid-nao-carregado');
  });

  it('4. selecao via clique deve atualizar FormControl, emitir selectionChange com data, fechar painel e exibir rotulo', () => {
    const itens: SearchableSelectOption<ItemTeste>[] = [
      {
        value: 'calc-1',
        label: 'Obra João · PVC Branco',
        sublabel: '20 m²',
        data: { id: 'calc-1', codigo: 'OBRA-1' },
      },
      {
        value: 'calc-2',
        label: 'Obra Maria',
        data: { id: 'calc-2', codigo: 'OBRA-2' },
      },
    ];
    host.loadOptions.set(() => of({ items: itens, total: 2 }));

    fixture.detectChanges();
    obterTrigger().click();
    fixture.detectChanges();

    const botoes = obterOpcoes();
    expect(botoes.length).toBe(2);
    expect(botoes[0].textContent).toContain('20 m²');

    botoes[0].click();
    fixture.detectChanges();

    expect(host.control.value).toBe('calc-1');
    expect(host.control.touched).toBeTrue();
    expect(host.ultimoSelecionado).toEqual(itens[0]);
    expect(host.ultimoSelecionado?.data).toEqual({
      id: 'calc-1',
      codigo: 'OBRA-1',
    });
    expect(obterPainel()).toBeNull();
    expect(obterTrigger().textContent).toContain('Obra João · PVC Branco');
  });

  it('5. allowClear = true com clearLabel = "Todos" deve limpar para "" e emitir selectionChange(null)', () => {
    host.allowClear.set(true);
    host.placeholder.set('Todos');
    host.clearLabel.set('Todos');
    host.control.setValue('prod-1');
    host.selectedOption.set({
      value: 'prod-1',
      label: 'Régua PVC (PVC-200)',
      data: { id: 'prod-1', codigo: 'PVC-200' },
    });
    host.loadOptions.set(() =>
      of({
        items: [
          {
            value: 'prod-1',
            label: 'Régua PVC (PVC-200)',
            data: { id: 'prod-1', codigo: 'PVC-200' },
          },
        ],
        total: 1,
      }),
    );

    fixture.detectChanges();
    expect(obterTrigger().textContent).toContain('Régua PVC (PVC-200)');

    obterTrigger().click();
    fixture.detectChanges();

    const opcoes = obterOpcoes();
    const opcaoLimpar = opcoes.find((el) => el.textContent?.trim() === 'Todos');
    expect(opcaoLimpar).toBeDefined();

    opcaoLimpar!.click();
    fixture.detectChanges();

    expect(host.control.value).toBe('');
    expect(host.ultimoSelecionado).toBeNull();
    expect(obterPainel()).toBeNull();
    expect(obterTrigger().textContent).toContain('Todos');
  });

  it('6. erro de rede deve exibir mensagem de erro e botao Tentar novamente que refaz a busca com o termo atual', fakeAsync(() => {
    let tentativas = 0;
    const loadSpy = jasmine
      .createSpy('loadOptions')
      .and.callFake((termo: string) => {
        if (termo === '') {
          return of({ items: criarOpcoes(1, 'Inicial'), total: 1 });
        }
        tentativas += 1;
        if (tentativas === 1) {
          return throwError(() => new Error('Falha de rede'));
        }
        return of({
          items: [
            {
              value: 'rec-1',
              label: 'PVC Recuperado',
              data: { id: 'rec-1', codigo: 'PVC' },
            },
          ],
          total: 1,
        });
      });
    host.loadOptions.set(loadSpy);

    fixture.detectChanges();
    obterTrigger().click();
    fixture.detectChanges();

    const inputBusca = obterInputBusca();
    inputBusca.value = 'pvc';
    inputBusca.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    tick(250);
    fixture.detectChanges();

    const painel = obterPainel();
    expect(painel).not.toBeNull();
    const botaoRetry = Array.from(
      painel!.querySelectorAll('button'),
    ).find((b) => b.textContent?.trim() === 'Tentar novamente');
    expect(botaoRetry).toBeDefined();
    expect(painel!.textContent).toContain('Não foi possível carregar');

    botaoRetry!.click();
    fixture.detectChanges();

    expect(loadSpy).toHaveBeenCalledWith('pvc');
    expect(loadSpy.calls.count()).toBe(3);
    expect(obterOpcoes().map((b) => b.textContent?.trim())).toEqual([
      'PVC Recuperado',
    ]);
  }));

  it('7. teclado (ArrowDown + Enter seleciona, Escape fecha) e estado disabled impede abertura', () => {
    const itens = criarOpcoes(2);
    const loadSpy = jasmine
      .createSpy('loadOptions')
      .and.returnValue(of({ items: itens, total: 2 }));
    host.loadOptions.set(loadSpy);

    fixture.detectChanges();
    const trigger = obterTrigger();
    trigger.click();
    fixture.detectChanges();

    const inputBusca = obterInputBusca();
    inputBusca.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }),
    );
    fixture.detectChanges();

    inputBusca.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }),
    );
    fixture.detectChanges();

    expect(host.control.value).toBe('id-1');
    expect(host.ultimoSelecionado).toEqual(itens[0]);
    expect(obterPainel()).toBeNull();

    // Abre novamente e fecha com Escape devolvendo foco ao trigger
    trigger.click();
    fixture.detectChanges();
    expect(obterPainel()).not.toBeNull();

    obterInputBusca().dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    fixture.detectChanges();

    expect(obterPainel()).toBeNull();
    expect(document.activeElement).toBe(trigger);

    // Estado disabled impede abertura
    host.control.disable();
    fixture.detectChanges();

    expect(trigger.disabled).toBeTrue();
    const chamadasAntes = loadSpy.calls.count();
    trigger.click();
    fixture.detectChanges();

    expect(obterPainel()).toBeNull();
    expect(loadSpy.calls.count()).toBe(chamadasAntes);
  });

  it('deve fechar ao clicar fora ou rolar ancestral, mas nao fechar ao rolar a propria lista', () => {
    host.loadOptions.set(() => of({ items: criarOpcoes(10), total: 10 }));
    fixture.detectChanges();

    obterTrigger().click();
    fixture.detectChanges();
    expect(obterPainel()).not.toBeNull();

    // Scroll na própria lista não fecha
    const lista = fixture.nativeElement.querySelector('[role="listbox"]') as HTMLElement;
    lista.dispatchEvent(new Event('scroll', { bubbles: false }));
    fixture.detectChanges();
    expect(obterPainel()).not.toBeNull();

    // Scroll fora do painel fecha
    window.dispatchEvent(new Event('scroll'));
    fixture.detectChanges();
    expect(obterPainel()).toBeNull();

    // Clique fora fecha
    obterTrigger().click();
    fixture.detectChanges();
    expect(obterPainel()).not.toBeNull();

    document.body.click();
    fixture.detectChanges();
    expect(obterPainel()).toBeNull();
  });

  it('deve posicionar painel com fixed z-index e inverter para cima quando espaco abaixo for menor que 240px', () => {
    host.loadOptions.set(() => of({ items: criarOpcoes(5), total: 5 }));
    fixture.detectChanges();

    const trigger = obterTrigger();
    const vh = window.innerHeight;
    spyOn(trigger, 'getBoundingClientRect').and.returnValue({
      top: vh - 80,
      bottom: vh - 40,
      left: 40,
      right: 340,
      width: 300,
      height: 40,
      x: 40,
      y: vh - 80,
      toJSON: () => ({}),
    });

    trigger.click();
    fixture.detectChanges();

    const painel = obterPainel()!;
    const computed = getComputedStyle(painel);
    expect(computed.position).toBe('fixed');
    expect(computed.zIndex).toBe('60');
    expect(painel.style.bottom).toBeTruthy();
    expect(painel.style.left).toBe('40px');
    expect(painel.style.width).toBe('300px');
  });

  it('deve exibir emptyText sem termo, noResultsText com busca vazia, navegar com ArrowUp e fechar no resize', fakeAsync(() => {
    host.emptyText.set('Lista vazia');
    host.noResultsText.set('Nada encontrado');
    host.loadOptions.set((termo) =>
      termo === 'xyz'
        ? of({ items: [], total: 0 })
        : termo === 'multi'
          ? of({ items: criarOpcoes(2), total: 2 })
          : of({ items: [], total: 0 }),
    );
    fixture.detectChanges();

    obterTrigger().click();
    fixture.detectChanges();
    expect(obterPainel()?.textContent).toContain('Lista vazia');

    const input = obterInputBusca();
    input.value = 'xyz';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    tick(250);
    fixture.detectChanges();
    expect(obterPainel()?.textContent).toContain('Nada encontrado');

    input.value = 'multi';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    tick(250);
    fixture.detectChanges();

    obterInputBusca().dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }),
    );
    fixture.detectChanges();
    obterInputBusca().dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }),
    );
    fixture.detectChanges();
    expect(host.control.value).toBe('id-2');

    obterTrigger().click();
    fixture.detectChanges();
    expect(obterPainel()).not.toBeNull();
    window.dispatchEvent(new Event('resize'));
    fixture.detectChanges();
    expect(obterPainel()).toBeNull();
  }));

  it('nao deve permitir ArrowDown/Enter acionarem opcoes antigas durante digitacao/debounce ou carregamento', fakeAsync(() => {
    const reqPvc$ = new Subject<SearchableSelectResult<ItemTeste>>();
    const opcoesIniciais = criarOpcoes(2);
    host.control.setValue('id-1');
    host.selectedOption.set(opcoesIniciais[0]);
    host.loadOptions.set((termo: string) => {
      if (termo === '') {
        return of({ items: opcoesIniciais, total: 2 });
      }
      return reqPvc$.asObservable();
    });
    fixture.detectChanges();

    obterTrigger().click();
    fixture.detectChanges();

    // Item pré-selecionado começa ativo
    expect(obterOpcoes()[0].classList.contains('select__option--active')).toBeTrue();

    // Ao digitar, zera o destaque imediatamente e ignora Enter/ArrowDown no debounce
    const input = obterInputBusca();
    input.value = 'pvc';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(
      obterOpcoes().some((el) => el.classList.contains('select__option--active')),
    ).toBeFalse();

    input.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }),
    );
    fixture.detectChanges();
    expect(host.control.value).toBe('id-1');
    expect(obterPainel()).not.toBeNull();

    input.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }),
    );
    input.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }),
    );
    fixture.detectChanges();
    expect(host.control.value).toBe('id-1');
    expect(obterPainel()).not.toBeNull();

    // Durante carregamento ("Carregando…"), também ignora ArrowDown/Enter
    tick(250);
    fixture.detectChanges();
    expect(obterPainel()?.textContent).toContain('Carregando…');

    input.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }),
    );
    input.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }),
    );
    fixture.detectChanges();
    expect(host.control.value).toBe('id-1');
    expect(obterPainel()).not.toBeNull();

    // Após resposta chegar, navegação volta a selecionar normalmente
    const novos = [
      {
        value: 'pvc-novo',
        label: 'PVC Novo',
        data: { id: 'pvc-novo', codigo: 'PVC' },
      },
    ];
    reqPvc$.next({ items: novos, total: 1 });
    fixture.detectChanges();

    input.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }),
    );
    input.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }),
    );
    fixture.detectChanges();
    expect(host.control.value).toBe('pvc-novo');
    expect(obterPainel()).toBeNull();
  }));

  it('deve manter painel aberto ao tabular ate Tentar novamente e restaurar foco ao input de busca ao tentar novamente', () => {
    const reqRetry$ = new Subject<SearchableSelectResult<ItemTeste>>();
    let chamadas = 0;
    host.loadOptions.set(() => {
      chamadas += 1;
      if (chamadas === 1) {
        return throwError(() => new Error('Falha'));
      }
      return reqRetry$.asObservable();
    });
    fixture.detectChanges();

    obterTrigger().click();
    fixture.detectChanges();

    const input = obterInputBusca();
    const retryBtn = obterPainel()!.querySelector(
      '.select__retry',
    ) as HTMLButtonElement;
    expect(retryBtn).not.toBeNull();

    // Tab do input para o botão de retry não fecha o painel
    input.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Tab',
        shiftKey: false,
        bubbles: true,
      }),
    );
    fixture.detectChanges();
    expect(obterPainel()).not.toBeNull();

    // Shift+Tab do botão de retry de volta ao input não fecha o painel
    retryBtn.focus();
    retryBtn.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Tab',
        shiftKey: true,
        bubbles: true,
      }),
    );
    fixture.detectChanges();
    expect(obterPainel()).not.toBeNull();

    // Clicar em Tentar novamente devolve foco ao input mesmo antes da resposta
    retryBtn.focus();
    retryBtn.click();
    fixture.detectChanges();

    expect(document.activeElement).toBe(obterInputBusca());
    expect(obterPainel()?.textContent).toContain('Carregando…');

    reqRetry$.next({ items: criarOpcoes(1), total: 1 });
    fixture.detectChanges();

    const inputAtual = obterInputBusca();
    inputAtual.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }),
    );
    inputAtual.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }),
    );
    fixture.detectChanges();
    expect(host.control.value).toBe('id-1');

    // Tab para fora do painel (quando não há mais focáveis após input/retry) move foco para #trigger antes do Tab nativo sem preventDefault
    host.loadOptions.set(() => throwError(() => new Error('Falha 2')));
    chamadas = 0;
    obterTrigger().click();
    fixture.detectChanges();
    const retryBtn2 = obterPainel()!.querySelector(
      '.select__retry',
    ) as HTMLButtonElement;
    retryBtn2.focus();
    const tabSaida = new KeyboardEvent('keydown', {
      key: 'Tab',
      shiftKey: false,
      bubbles: true,
      cancelable: true,
    });
    retryBtn2.dispatchEvent(tabSaida);
    fixture.detectChanges();
    expect(tabSaida.defaultPrevented).toBeFalse();
    expect(obterPainel()).toBeNull();
    expect(document.activeElement).toBe(obterTrigger());
  });

  it('deve devolver foco ao trigger em Shift+Tab (com preventDefault) e mover foco para trigger em Tab ao sair do painel', () => {
    host.loadOptions.set(() => of({ items: criarOpcoes(2), total: 2 }));
    fixture.detectChanges();

    const trigger = obterTrigger();
    trigger.click();
    fixture.detectChanges();

    const inputShift = obterInputBusca();
    inputShift.focus();
    const shiftTab = new KeyboardEvent('keydown', {
      key: 'Tab',
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });
    inputShift.dispatchEvent(shiftTab);
    fixture.detectChanges();

    expect(shiftTab.defaultPrevented).toBeTrue();
    expect(obterPainel()).toBeNull();
    expect(document.activeElement).toBe(trigger);

    trigger.click();
    fixture.detectChanges();

    const inputTab = obterInputBusca();
    inputTab.focus();
    const tabFrente = new KeyboardEvent('keydown', {
      key: 'Tab',
      shiftKey: false,
      bubbles: true,
      cancelable: true,
    });
    inputTab.dispatchEvent(tabFrente);
    fixture.detectChanges();

    expect(tabFrente.defaultPrevented).toBeFalse();
    expect(obterPainel()).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('nao deve exibir flash de noResultsText durante debounce de 250ms apos busca vazia ou erro e deve limitar busca a 120 caracteres', fakeAsync(() => {
    host.noResultsText.set('Nenhum resultado encontrado');
    host.loadOptions.set((termo: string) => {
      if (termo === 'vazio') {
        return of({ items: [], total: 0 });
      }
      if (termo === 'erro') {
        return throwError(() => new Error('Falha de rede'));
      }
      return of({ items: criarOpcoes(1), total: 1 });
    });
    fixture.detectChanges();

    obterTrigger().click();
    fixture.detectChanges();

    const input = obterInputBusca();
    expect(input.getAttribute('maxlength')).toBe('120');

    // Cenário 1: após busca com 0 resultados, digitar novamente exibe Carregando… no debounce
    input.value = 'vazio';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    tick(250);
    fixture.detectChanges();
    expect(obterPainel()?.textContent).toContain('Nenhum resultado encontrado');

    input.value = 'novo';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    tick(249);
    fixture.detectChanges();

    expect(obterPainel()?.textContent).toContain('Carregando…');
    expect(obterPainel()?.textContent).not.toContain('Nenhum resultado encontrado');

    tick(1);
    fixture.detectChanges();
    expect(obterOpcoes().length).toBe(1);

    // Cenário 2: após erro de rede, digitar novamente exibe Carregando… no debounce
    input.value = 'erro';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    tick(250);
    fixture.detectChanges();
    expect(obterPainel()?.textContent).toContain('Não foi possível carregar');

    input.value = 'recupera';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    tick(249);
    fixture.detectChanges();

    expect(obterPainel()?.textContent).toContain('Carregando…');
    expect(obterPainel()?.textContent).not.toContain('Nenhum resultado encontrado');

    tick(1);
    fixture.detectChanges();
    expect(obterOpcoes().length).toBe(1);
  }));

  it('deve permitir destacar e acionar a opcao allowClear via teclado', () => {
    const itens = criarOpcoes(2);
    host.allowClear.set(true);
    host.placeholder.set('Todos');
    host.clearLabel.set('Todos');
    host.control.setValue('id-1');
    host.selectedOption.set(itens[0]);
    host.loadOptions.set(() => of({ items: itens, total: 2 }));
    fixture.detectChanges();

    obterTrigger().click();
    fixture.detectChanges();

    // Com id-1 selecionado, ArrowUp move o destaque para a opção de limpar (Todos)
    const input = obterInputBusca();
    input.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }),
    );
    fixture.detectChanges();

    const opcoes = obterOpcoes();
    const limparBtn = opcoes[0];
    expect(limparBtn.textContent?.trim()).toBe('Todos');
    expect(limparBtn.classList.contains('select__option--active')).toBeTrue();
    expect(limparBtn.id).toBeTruthy();
    expect(input.getAttribute('aria-activedescendant')).toBe(limparBtn.id);

    input.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }),
    );
    fixture.detectChanges();

    expect(host.control.value).toBe('');
    expect(host.ultimoSelecionado).toBeNull();
    expect(obterPainel()).toBeNull();
    expect(obterTrigger().textContent).toContain('Todos');
  });
});
