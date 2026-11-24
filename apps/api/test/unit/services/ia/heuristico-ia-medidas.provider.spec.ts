import { HeuristicoIaMedidasProvider } from '../../../../src/services/ia/heuristico-ia-medidas.provider';

describe('HeuristicoIaMedidasProvider', () => {
  const provider = new HeuristicoIaMedidasProvider();

  it('deve interpretar L×C com quantidade', async () => {
    const resultado = await provider.interpretar(
      '2 cômodos de 3x3 e outro de 7x9, PVC branco',
    );
    expect(resultado.comodos).toHaveLength(3);
    expect(resultado.comodos.reduce((acc, c) => acc + c.areaM2, 0)).toBeCloseTo(
      81,
      4,
    );
    expect(resultado.tipoAcabamentoInferido).toBe('PVC Branco');
  });

  it('deve interpretar áreas em m² com quantidade (caso conversa)', async () => {
    const resultado = await provider.interpretar(
      'Preciso de orçamento: 3 cômodos com 35m², 2 cômodos com 50m² e outros 2 com 125m²',
    );

    expect(resultado.comodos).toHaveLength(7);
    expect(resultado.comodos.reduce((acc, c) => acc + c.areaM2, 0)).toBeCloseTo(
      455,
      4,
    );
    expect(resultado.comodos.every((c) => c.dimensoesInferidas)).toBe(true);
  });
});
