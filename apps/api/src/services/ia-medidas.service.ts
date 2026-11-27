import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InterpretacaoMedidasResultado } from './ia/ia-medidas.types';
import { OpenRouterIaMedidasProvider } from './ia/openrouter-ia-medidas.provider';

export type { InterpretacaoMedidasResultado } from './ia/ia-medidas.types';

/**
 * Fachada do Assistente de IA (CU05).
 * Usa exclusivamente OpenRouter (OPENROUTER_API_KEY obrigatória).
 */
@Injectable()
export class IaMedidasService {
  private readonly logger = new Logger(IaMedidasService.name);

  constructor(private readonly openRouter: OpenRouterIaMedidasProvider) {
    if (this.openRouter.estaHabilitado()) {
      this.logger.log(
        `Assistente de IA: OpenRouter ativo (modelo=${this.openRouter.obterModeloConfigurado()})`,
      );
    } else {
      this.logger.warn(
        'Assistente de IA: OPENROUTER_API_KEY não configurada — interpretação por IA indisponível',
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

    if (!this.openRouter.estaHabilitado()) {
      throw new ServiceUnavailableException({
        motivo: 'OpenRouter não configurado (OPENROUTER_API_KEY ausente)',
        orientacao:
          'Configure OPENROUTER_API_KEY no serviço da API ou use a aba Cálculo Manual',
      });
    }

    return this.openRouter.interpretar(texto);
  }

  usandoOpenRouter(): boolean {
    return this.openRouter.estaHabilitado();
  }
}
