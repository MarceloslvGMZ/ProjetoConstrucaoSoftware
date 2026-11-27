import {
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { OpenRouterIaMedidasProvider } from '../../../../src/services/ia/openrouter-ia-medidas.provider';

describe('OpenRouterIaMedidasProvider', () => {
  const chaveOriginal = process.env.OPENROUTER_API_KEY;
  const modeloOriginal = process.env.OPENROUTER_MODEL;
  let fetchMock: jest.SpyInstance;

  afterEach(() => {
    if (chaveOriginal === undefined) {
      delete process.env.OPENROUTER_API_KEY;
    } else {
      process.env.OPENROUTER_API_KEY = chaveOriginal;
    }
    if (modeloOriginal === undefined) {
      delete process.env.OPENROUTER_MODEL;
    } else {
      process.env.OPENROUTER_MODEL = modeloOriginal;
    }
    fetchMock?.mockRestore();
  });

  function criarProviderComChave(): OpenRouterIaMedidasProvider {
    process.env.OPENROUTER_API_KEY = 'sk-or-test';
    process.env.OPENROUTER_MODEL = 'openrouter/free';
    return new OpenRouterIaMedidasProvider();
  }

  it('deve reportar desabilitado sem API key', () => {
    delete process.env.OPENROUTER_API_KEY;
    const provider = new OpenRouterIaMedidasProvider();
    expect(provider.estaHabilitado()).toBe(false);
  });

  it('deve interpretar JSON válido do OpenRouter', async () => {
    const provider = criarProviderComChave();
    fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  comodos: [
                    { nome: 'Sala', larguraM: 3, comprimentoM: 3 },
                    { nome: 'Sala', larguraM: 3, comprimentoM: 3 },
                    { nome: 'Quarto', larguraM: 7, comprimentoM: 9 },
                  ],
                  tipoAcabamento: 'PVC Branco',
                }),
              },
            },
          ],
        }),
    } as Response);

    const resultado = await provider.interpretar(
      '2 cômodos de 3x3 e outro de 7x9, PVC branco',
    );

    expect(resultado.provedor).toBe('openrouter');
    expect(resultado.comodos).toHaveLength(3);
    expect(resultado.tipoAcabamentoInferido).toBe('PVC Branco');
    expect(fetchMock).toHaveBeenCalled();
  });

  it('deve lançar ServiceUnavailableException em falha HTTP (E2)', async () => {
    const provider = criarProviderComChave();
    fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: false,
      status: 503,
      text: () => Promise.resolve('unavailable'),
    } as Response);

    await expect(provider.interpretar('sala 4x5')).rejects.toThrow(
      ServiceUnavailableException,
    );
  });

  it('deve lançar BadRequestException quando nenhum cômodo for identificado (E3)', async () => {
    const provider = criarProviderComChave();
    fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          choices: [
            {
              message: {
                content: '{"comodos":[],"tipoAcabamento":null}',
              },
            },
          ],
        }),
    } as Response);

    await expect(
      provider.interpretar('quero um orçamento rápido'),
    ).rejects.toThrow(BadRequestException);
  });

  it('deve expandir áreas em m² com quantidade e marcar dimensões inferidas', async () => {
    const provider = criarProviderComChave();
    fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  comodos: [
                    {
                      nome: 'Cômodo',
                      larguraM: null,
                      comprimentoM: null,
                      areaM2: 35,
                      quantidade: 3,
                    },
                    {
                      nome: 'Cômodo',
                      larguraM: null,
                      comprimentoM: null,
                      areaM2: 50,
                      quantidade: 2,
                    },
                    {
                      nome: 'Cômodo',
                      larguraM: null,
                      comprimentoM: null,
                      areaM2: 125,
                      quantidade: 2,
                    },
                  ],
                  tipoAcabamento: null,
                }),
              },
            },
          ],
        }),
    } as Response);

    const resultado = await provider.interpretar(
      '7 cômodos: 3 com 35m², 2 com 50m² e 2 com 125m²',
    );

    expect(resultado.comodos).toHaveLength(7);
    expect(resultado.comodos.reduce((acc, c) => acc + c.areaM2, 0)).toBeCloseTo(
      455,
      4,
    );
    expect(resultado.comodos.every((c) => c.dimensoesInferidas)).toBe(true);
  });

  it('deve marcar L=C com muitas casas decimais como dimensões inferidas (√área)', async () => {
    const provider = criarProviderComChave();
    fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  comodos: [
                    {
                      nome: 'Cômodo',
                      larguraM: 4.9497,
                      comprimentoM: 4.9497,
                      areaM2: null,
                      quantidade: 1,
                    },
                  ],
                  tipoAcabamento: null,
                }),
              },
            },
          ],
        }),
    } as Response);

    const resultado = await provider.interpretar(
      'Sala e Cozinha: 7,0m x 3,5m (24,5 m²)',
    );

    expect(resultado.comodos).toHaveLength(1);
    expect(resultado.comodos[0].dimensoesInferidas).toBe(true);
  });
});

