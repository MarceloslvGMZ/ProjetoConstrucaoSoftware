import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { HeuristicoIaMedidasProvider } from './ia/heuristico-ia-medidas.provider';
import { InterpretacaoMedidasResultado } from './ia/ia-medidas.types';
import { OpenRouterIaMedidasProvider } from './ia/openrouter-ia-medidas.provider';

export type { InterpretacaoMedidasResultado } from './ia/ia-medidas.types';

/**
 * Fachada do Assistente de IA (CU05).
 * - Com OPENROUTER_API_KEY: tenta OpenRouter; se não identificar medidas ou
 *   a API falhar, cai no interpretador heurístico local.
 * - Sem chave: usa só o heurístico.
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

    if (!this.openRouter.estaHabilitado()) {
      return this.heuristico.interpretar(texto);
    }

    try {
      return await this.openRouter.interpretar(texto);
    } catch (erro) {
      const podeDegradar =
        erro instanceof BadRequestException ||
        erro instanceof ServiceUnavailableException;

      if (!podeDegradar) {
        throw erro;
      }

      this.logger.warn(
        `OpenRouter indisponível ou sem medidas — tentando heurístico (${erro instanceof Error ? erro.message : String(erro)})`,
      );

      try {
        return await this.heuristico.interpretar(texto);
      } catch {
        throw erro;
      }
    }
  }

  usandoOpenRouter(): boolean {
    return this.openRouter.estaHabilitado();
  }
}
