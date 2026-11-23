import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  OpenRouterConfig,
  carregarOpenRouterConfig,
} from '../../config/openrouter.config';
import { ComodoIdentificado } from '../../models/calculo-materiais/calculo-materiais.model';
import {
  IaMedidasProvider,
  InterpretacaoMedidasResultado,
} from './ia-medidas.types';

interface OpenRouterComodoJson {
  nome?: string;
  larguraM?: number | string;
  comprimentoM?: number | string;
}

interface OpenRouterRespostaJson {
  comodos?: OpenRouterComodoJson[];
  tipoAcabamento?: string | null;
}

/**
 * Provedor OpenRouter para interpretação de medidas em texto livre (CU05).
 * A chave e o modelo são lidos de OPENROUTER_API_KEY / OPENROUTER_MODEL.
 */
@Injectable()
export class OpenRouterIaMedidasProvider implements IaMedidasProvider {
  readonly nome = 'openrouter' as const;
  private readonly logger = new Logger(OpenRouterIaMedidasProvider.name);
  private readonly config: OpenRouterConfig;

  constructor() {
    this.config = carregarOpenRouterConfig();
  }

  estaHabilitado(): boolean {
    return this.config.habilitado;
  }

  obterModeloConfigurado(): string {
    return this.config.model;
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

    if (!this.config.habilitado) {
      throw new ServiceUnavailableException({
        motivo: 'OpenRouter não configurado (OPENROUTER_API_KEY ausente)',
        orientacao: 'Utilize a aba Cálculo Manual ou configure a chave no .env',
      });
    }

    const conteudo = await this.chamarOpenRouter(texto);
    const parseado = this.extrairJson(conteudo);
    const comodos = this.mapearComodos(parseado.comodos ?? []);

    if (comodos.length === 0) {
      throw new BadRequestException({
        campo: 'textoLivre',
        motivo:
          'Não foi possível identificar cômodos ou medidas no texto informado. Reescreva informando dimensões (ex.: "2 cômodos de 3x3 e outro de 7x9").',
      });
    }

    const tipo =
      typeof parseado.tipoAcabamento === 'string' &&
      parseado.tipoAcabamento.trim()
        ? parseado.tipoAcabamento.trim()
        : null;

    return {
      comodos,
      tipoAcabamentoInferido: tipo,
      provedor: 'openrouter',
    };
  }

  private async chamarOpenRouter(textoLivre: string): Promise<string> {
    const url = `${this.config.baseUrl}/chat/completions`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.timeoutMs);

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.config.apiKey}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': 'https://forros.local',
          'X-Title': 'ForrOS CU05',
        },
        body: JSON.stringify({
          model: this.config.model,
          temperature: 0,
          messages: [
            {
              role: 'system',
              content: this.promptSistema(),
            },
            {
              role: 'user',
              content: textoLivre,
            },
          ],
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const corpo = await response.text().catch(() => '');
        this.logger.warn(
          `OpenRouter HTTP ${response.status}: ${corpo.slice(0, 300)}`,
        );
        throw new ServiceUnavailableException({
          motivo:
            'Serviço de IA indisponível (falha ou tempo de resposta excedido)',
          orientacao:
            'Utilize a aba Cálculo Manual enquanto a IA estiver indisponível',
          detalheHttp: response.status,
        });
      }

      const payload = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const content = payload.choices?.[0]?.message?.content?.trim();
      if (!content) {
        throw new ServiceUnavailableException({
          motivo: 'Serviço de IA retornou resposta vazia',
          orientacao:
            'Utilize a aba Cálculo Manual enquanto a IA estiver indisponível',
        });
      }
      return content;
    } catch (erro) {
      if (
        erro instanceof ServiceUnavailableException ||
        erro instanceof BadRequestException
      ) {
        throw erro;
      }

      this.logger.warn(
        `Falha ao chamar OpenRouter: ${erro instanceof Error ? erro.message : String(erro)}`,
      );
      throw new ServiceUnavailableException({
        motivo:
          'Serviço de IA indisponível (indisponibilidade, falha ou tempo de resposta excedido)',
        orientacao:
          'Utilize a aba Cálculo Manual enquanto a IA estiver indisponível',
      });
    } finally {
      clearTimeout(timer);
    }
  }

  private promptSistema(): string {
    return [
      'Você extrai cômodos e medidas de mensagens de clientes sobre forro/PVC.',
      'Responda APENAS com JSON válido, sem markdown, no formato:',
      '{"comodos":[{"nome":"Sala","larguraM":3,"comprimentoM":4}],"tipoAcabamento":"PVC Branco"|null}',
      'Regras:',
      '- Dimensões sempre em metros (números > 0).',
      '- Se houver quantidade (ex.: "2 cômodos de 3x3"), repita o cômodo na lista.',
      '- tipoAcabamento só se estiver explícito (ex.: PVC Branco, PVC Amadeirado); senão null.',
      '- Não invente cômodos sem medidas. Se nada for identificável, retorne {"comodos":[],"tipoAcabamento":null}.',
    ].join(' ');
  }

  private extrairJson(conteudo: string): OpenRouterRespostaJson {
    const limpo = conteudo
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();

    try {
      return JSON.parse(limpo) as OpenRouterRespostaJson;
    } catch {
      const match = limpo.match(/\{[\s\S]*\}/);
      if (!match) {
        throw new BadRequestException({
          campo: 'textoLivre',
          motivo:
            'Não foi possível interpretar a resposta da IA. Reescreva o texto com as medidas dos cômodos.',
        });
      }
      try {
        return JSON.parse(match[0]) as OpenRouterRespostaJson;
      } catch {
        throw new BadRequestException({
          campo: 'textoLivre',
          motivo:
            'Não foi possível interpretar a resposta da IA. Reescreva o texto com as medidas dos cômodos.',
        });
      }
    }
  }

  private mapearComodos(bruto: OpenRouterComodoJson[]): ComodoIdentificado[] {
    const comodos: ComodoIdentificado[] = [];
    for (const item of bruto) {
      const largura = Number(
        typeof item.larguraM === 'string'
          ? item.larguraM.replace(',', '.')
          : item.larguraM,
      );
      const comprimento = Number(
        typeof item.comprimentoM === 'string'
          ? item.comprimentoM.replace(',', '.')
          : item.comprimentoM,
      );
      if (
        !Number.isFinite(largura) ||
        !Number.isFinite(comprimento) ||
        largura <= 0 ||
        comprimento <= 0
      ) {
        continue;
      }
      comodos.push(
        new ComodoIdentificado({
          nome: (item.nome?.trim() || `Cômodo ${comodos.length + 1}`).slice(
            0,
            80,
          ),
          larguraM: largura,
          comprimentoM: comprimento,
        }),
      );
    }
    return comodos;
  }
}
