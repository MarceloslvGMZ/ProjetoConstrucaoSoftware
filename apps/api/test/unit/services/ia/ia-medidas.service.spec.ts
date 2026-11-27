import { ServiceUnavailableException } from '@nestjs/common';
import { ComodoIdentificado } from '../../../../src/models/calculo-materiais/calculo-materiais.model';
import { OpenRouterIaMedidasProvider } from '../../../../src/services/ia/openrouter-ia-medidas.provider';
import { IaMedidasService } from '../../../../src/services/ia-medidas.service';

describe('IaMedidasService', () => {
  function criarServico(remoto: {
    interpretar: jest.Mock;
    estaHabilitado: jest.Mock;
    obterModeloConfigurado: jest.Mock;
  }): IaMedidasService {
    return new IaMedidasService(
      remoto as unknown as OpenRouterIaMedidasProvider,
    );
  }

  it('exige OpenRouter configurado', async () => {
    const service = criarServico({
      interpretar: jest.fn(),
      estaHabilitado: jest.fn().mockReturnValue(false),
      obterModeloConfigurado: jest.fn().mockReturnValue('test'),
    });

    await expect(service.interpretar('Sala 3x4')).rejects.toThrow(
      ServiceUnavailableException,
    );
  });

  it('delega ao OpenRouter quando habilitado', async () => {
    const interpretacao = {
      provedor: 'openrouter' as const,
      tipoAcabamentoInferido: 'PVC Amadeirado',
      comodos: [
        new ComodoIdentificado({
          nome: 'Sala e Cozinha',
          larguraM: 7,
          comprimentoM: 3.5,
          areaM2: 24.5,
        }),
      ],
    };
    const remoto = {
      interpretar: jest.fn().mockResolvedValue(interpretacao),
      estaHabilitado: jest.fn().mockReturnValue(true),
      obterModeloConfigurado: jest.fn().mockReturnValue('openrouter/free'),
    };

    const service = criarServico(remoto);
    const resultado = await service.interpretar(
      'Sala e Cozinha: 7,0m x 3,5m (24,5 m²)',
    );

    expect(resultado).toEqual(interpretacao);
    expect(remoto.interpretar).toHaveBeenCalledWith(
      'Sala e Cozinha: 7,0m x 3,5m (24,5 m²)',
    );
  });
});
