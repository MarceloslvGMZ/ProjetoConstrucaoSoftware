import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { HeuristicoIaMedidasProvider } from './ia/heuristico-ia-medidas.provider';
import { InterpretacaoMedidasResultado } from './ia/ia-medidas.types';
import { OpenRouterIaMedidasProvider } from './ia/openrouter-ia-medidas.provider';

export type { InterpretacaoMedidasResultado } from './ia/ia-medidas.types';

/**
 * Fachada do Assistente de IA (CU05).
 * - Com OPENROUTER_API_KEY: usa OpenRouter (E2 em caso de falha).
 * - Sem chave: usa interpretador heurístico local (dev/testes).
 */
@Injectable()
export class IaMedidasService {
  private readonly logger = new Logger(IaMedidasService.name);

  constructor(
    private readonly openRouter: OpenRouterIaMedidasProvider,
    private readonly heuristico: HeuristicoIaMedidasProvider,
  ) {
    if (this.openRouter.estaHabilitado()) {
      this.logger.log(
        `Assistente de IA: OpenRouter ativo (modelo=${this.openRouter.obterModeloConfigurado()})`,
      );
    } else {
      this.logger.warn(
        'Assistente de IA: OPENROUTER_API_KEY não configurada — usando interpretador heurístico local',
      );
    }
  }

  async interpretar(
    textoLivre: string,
  ): Promise<InterpretacaoMedidasResultado> {
    const texto = textoLivre?.trim();
    if (!texto) {
      throw new BadRequestException({
        campo: 'textoLivre',
        motivo: 'Informe as medidas em texto livre',
      });
    }

    if (this.openRouter.estaHabilitado()) {
      return this.openRouter.interpretar(texto);
    }

    return this.heuristico.interpretar(texto);
  }

  usandoOpenRouter(): boolean {
    return this.openRouter.estaHabilitado();
  }
}
