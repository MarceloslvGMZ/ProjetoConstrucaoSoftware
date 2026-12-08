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
      'Você extrai ambientes e medidas para orçamento de forro (ForrOS).',
      'Responda SOMENTE com um objeto JSON válido, sem markdown e sem texto fora do JSON.',
      'Schema:',
      '{"comodos":[{"nome":"string","larguraM":number|null,"comprimentoM":number|null,"areaM2":number|null,"quantidade":number}],"tipoAcabamento":"string"|null}',
      '',
      'PRIORIDADE DE EXTRAÇÃO (obrigatório):',
      '1) Se o ambiente trouxer laterais no formato L x C (ex.: 7,0m x 3,5m, 3x4, 3×4), copie ESSAS laterais em larguraM e comprimentoM.',
      '2) NUNCA calcule raiz quadrada da área. NUNCA invente sala quadrada (L=C=√área). Isso é erro grave.',
      '3) Se houver L×C e também área entre parênteses (24,5 m²), use as laterais; areaM2 pode ser L*C ou a área citada.',
      '4) Só use areaM2 com larguraM/comprimentoM null quando o texto NÃO tiver laterais (ex.: "cômodo com 35m²").',
      '5) Preserve o nome do ambiente exatamente como no texto (Sala e Cozinha, Quarto 1, Banheiro, Corredor...). Remova só sufixos tipo "(integradas)".',
      '6) Ignore cumprimentos e frases sem medida ("Olá", "gostaria de orçamento").',
      '7) Vírgula decimal = ponto (7,0 → 7.0). quantidade >= 1. "2 de 3x3" → quantidade 2.',
      '8) tipoAcabamento: se o texto citar cor, modelo ou acabamento (branco, cinza, amadeirado, rosa, drywall...), copie essa menção. Não substitua por outro acabamento. Se não citar, null.',
      '9) Sem nenhuma medida: {"comodos":[],"tipoAcabamento":null}.',
      '',
      'Exemplo A — laterais explícitas (caso WhatsApp):',
      'Entrada:',
      'Sala e Cozinha (integradas): 7,0m x 3,5m (24,5 m²)',
      'Quarto 1: 3,5m x 3,0m (10,5 m²)',
      'Banheiro: 2,4m x 1,5m (3,6 m²)',
      'Saída correta:',
      '{"comodos":[{"nome":"Sala e Cozinha","larguraM":7.0,"comprimentoM":3.5,"areaM2":24.5,"quantidade":1},{"nome":"Quarto 1","larguraM":3.5,"comprimentoM":3.0,"areaM2":10.5,"quantidade":1},{"nome":"Banheiro","larguraM":2.4,"comprimentoM":1.5,"areaM2":3.6,"quantidade":1}],"tipoAcabamento":null}',
      'Saída ERRADA (proibida): L=C=4.9497 ou nomes "Cômodo 1".',
      '',
      'Exemplo B — só áreas:',
      'Entrada: "7 cômodos: 3 com 35m², 2 com 50m² e 2 com 125m²"',
      'Saída: {"comodos":[{"nome":"Cômodo","larguraM":null,"comprimentoM":null,"areaM2":35,"quantidade":3},{"nome":"Cômodo","larguraM":null,"comprimentoM":null,"areaM2":50,"quantidade":2},{"nome":"Cômodo","larguraM":null,"comprimentoM":null,"areaM2":125,"quantidade":2}],"tipoAcabamento":null}',
      '',
      'Exemplo C — conversa curta:',
      'Entrada: "oi, preciso de 2 cômodos de 3x3 e outro de 7x9, pvc branco"',
      'Saída: {"comodos":[{"nome":"Cômodo","larguraM":3,"comprimentoM":3,"areaM2":null,"quantidade":2},{"nome":"Cômodo","larguraM":7,"comprimentoM":9,"areaM2":null,"quantidade":1}],"tipoAcabamento":"PVC Branco"}',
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
        const lateraisIguais = Math.abs(largura - comprimento) < 0.05;
        const pareceQuadradoDaArea =
          areaInformada !== null &&
          lateraisIguais &&
          Math.abs(largura * comprimento - areaInformada) < 0.15;
        // Modelo free às vezes devolve L=C=√área (ex.: 4.9497) sem areaM2.
        const pareceSqrtInventado =
          lateraisIguais && this.casasDecimais(largura) >= 3;
        base = new ComodoIdentificado({
          nome: this.nomeComodo(item.nome, comodos.length),
          larguraM: largura,
          comprimentoM: comprimento,
          areaM2: areaInformada ?? undefined,
          dimensoesInferidas: pareceQuadradoDaArea || pareceSqrtInventado,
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

  /** Quantidade de casas decimais no literal numérico (ex.: 4.9497 → 4). */
  private casasDecimais(valor: number): number {
    const texto = String(valor);
    const ponto = texto.indexOf('.');
    if (ponto < 0) {
      return 0;
    }
    return texto.length - ponto - 1;
  }
}
