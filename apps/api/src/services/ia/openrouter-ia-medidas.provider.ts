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
  larguraM?: number | string | null;
  comprimentoM?: number | string | null;
  /** Área informada sem laterais (ex.: "35m²"). */
  areaM2?: number | string | null;
  quantidade?: number | string | null;
}

interface OpenRouterRespostaJson {
  comodos?: OpenRouterComodoJson[];
  tipoAcabamento?: string | null;
}

/**
 * Provedor OpenRouter para interpretação de medidas em texto livre (CU05).
 * Aceita mensagens de conversa (WhatsApp/encaminhadas), L×C e áreas em m².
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
          'Não foi possível identificar cômodos ou medidas no texto informado. Reescreva informando dimensões (ex.: "2 cômodos de 3x3 e outro de 7x9") ou áreas (ex.: "3 cômodos com 35m²").',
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
    // Alguns modelos free rejeitam response_format; tenta com e sem.
    try {
      return await this.executarChat(textoLivre, true);
    } catch (erro) {
      if (
        erro instanceof ServiceUnavailableException &&
        (erro.getResponse() as { detalheHttp?: number })?.detalheHttp === 400
      ) {
        this.logger.warn(
          'OpenRouter rejeitou response_format — repetindo sem JSON mode',
        );
        return this.executarChat(textoLivre, false);
      }
      throw erro;
    }
  }

  private async executarChat(
    textoLivre: string,
    comJsonMode: boolean,
  ): Promise<string> {
    const url = `${this.config.baseUrl}/chat/completions`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.timeoutMs);

    const body: Record<string, unknown> = {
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
    };
    if (comJsonMode) {
      body.response_format = { type: 'json_object' };
    }

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.config.apiKey}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': this.config.httpReferer,
          'X-Title': this.config.appTitle,
        },
        body: JSON.stringify(body),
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
      'Você é o extrator de medidas do sistema ForrOS (forro PVC/drywall).',
      'O texto pode ser mensagem de cliente, trecho de WhatsApp, áudio transcrito ou conversa encaminhada — ignore cumprimentos, preços pedidos e ruído; foque em ambientes e medidas.',
      'Responda APENAS com JSON válido (sem markdown) no formato:',
      '{"comodos":[{"nome":"Sala","larguraM":3,"comprimentoM":4,"areaM2":null,"quantidade":1}],"tipoAcabamento":"PVC Branco"|null}',
      'Campos por cômodo:',
      '- nome: string curta (Sala, Quarto, Cômodo 1...).',
      '- larguraM e comprimentoM: metros > 0 quando o texto trouxer laterais (3x4, 3 x 4, 3×4, 3 por 4, 3m x 4m).',
      '- areaM2: metros quadrados > 0 quando o texto trouxer só área (35m², 35 m2, 35 metros quadrados) sem laterais.',
      '- quantidade: inteiro >= 1; se o texto disser "3 cômodos com 35m²", use um item com areaM2=35 e quantidade=3 (NÃO invente laterais).',
      'Regras:',
      '1) Prefira laterais quando existirem; use areaM2 somente quando não houver L×C.',
      '2) Nunca invente cômodos sem medida (nem laterais nem área).',
      '3) Expanda quantidades: "2 de 3x3" => quantidade 2 (ou dois itens idênticos).',
      '4) Aceite vírgula decimal (12,5 = 12.5) e unidades abreviadas.',
      '5) tipoAcabamento só se explícito (PVC Branco, PVC Amadeirado, forro branco, amadeirado...); senão null.',
      '6) Se nada mensurável for encontrado, retorne {"comodos":[],"tipoAcabamento":null}.',
      'Exemplos:',
      'Entrada: "oi, preciso de 2 cômodos de 3x3 e outro de 7x9, pvc branco"',
      'Saída: {"comodos":[{"nome":"Cômodo","larguraM":3,"comprimentoM":3,"areaM2":null,"quantidade":2},{"nome":"Cômodo","larguraM":7,"comprimentoM":9,"areaM2":null,"quantidade":1}],"tipoAcabamento":"PVC Branco"}',
      'Entrada: "7 cômodos: 3 com 35m², 2 com 50m² e 2 com 125m²"',
      'Saída: {"comodos":[{"nome":"Cômodo","larguraM":null,"comprimentoM":null,"areaM2":35,"quantidade":3},{"nome":"Cômodo","larguraM":null,"comprimentoM":null,"areaM2":50,"quantidade":2},{"nome":"Cômodo","larguraM":null,"comprimentoM":null,"areaM2":125,"quantidade":2}],"tipoAcabamento":null}',
    ].join('\n');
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
      const quantidade = this.lerQuantidade(item.quantidade);
      const largura = this.lerNumeroPositivo(item.larguraM);
      const comprimento = this.lerNumeroPositivo(item.comprimentoM);
      const areaInformada = this.lerNumeroPositivo(item.areaM2);

      let base: ComodoIdentificado | null = null;

      if (largura !== null && comprimento !== null) {
        base = new ComodoIdentificado({
          nome: this.nomeComodo(item.nome, comodos.length),
          larguraM: largura,
          comprimentoM: comprimento,
          dimensoesInferidas: false,
        });
      } else if (areaInformada !== null) {
        // Aproximação quadrada para permitir perímetro/perfis quando só há área.
        const lado = Number(Math.sqrt(areaInformada).toFixed(4));
        base = new ComodoIdentificado({
          nome: this.nomeComodo(item.nome, comodos.length),
          larguraM: lado,
          comprimentoM: lado,
          areaM2: areaInformada,
          dimensoesInferidas: true,
        });
      }

      if (!base) {
        continue;
      }

      for (let i = 0; i < quantidade; i++) {
        const nome =
          quantidade > 1
            ? `${base.nome} ${comodos.length + 1}`.slice(0, 80)
            : base.nome;
        comodos.push(
          new ComodoIdentificado({
            nome,
            larguraM: base.larguraM,
            comprimentoM: base.comprimentoM,
            areaM2: base.areaM2,
            dimensoesInferidas: base.dimensoesInferidas,
          }),
        );
      }
    }

    return comodos;
  }

  private nomeComodo(nome: string | undefined, indiceAtual: number): string {
    const limpo = nome?.trim();
    if (limpo) {
      return limpo.slice(0, 80);
    }
    return `Cômodo ${indiceAtual + 1}`;
  }

  private lerQuantidade(valor: number | string | null | undefined): number {
    const n = this.lerNumeroPositivo(valor);
    if (n === null) {
      return 1;
    }
    return Math.min(50, Math.max(1, Math.round(n)));
  }

  private lerNumeroPositivo(
    valor: number | string | null | undefined,
  ): number | null {
    if (valor === null || valor === undefined || valor === '') {
      return null;
    }
    const n = Number(
      typeof valor === 'string' ? valor.trim().replace(',', '.') : valor,
    );
    if (!Number.isFinite(n) || n <= 0) {
      return null;
    }
    return n;
  }
}
