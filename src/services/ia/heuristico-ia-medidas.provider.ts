import { BadRequestException, Injectable } from '@nestjs/common';
import { ComodoIdentificado } from '../../models/calculo-materiais/calculo-materiais.model';
import {
  IaMedidasProvider,
  InterpretacaoMedidasResultado,
} from './ia-medidas.types';

/**
 * Interpretador local determinístico (fallback sem API key / testes).
 */
@Injectable()
export class HeuristicoIaMedidasProvider implements IaMedidasProvider {
  readonly nome = 'heuristico' as const;

  interpretar(textoLivre: string): Promise<InterpretacaoMedidasResultado> {
    const texto = textoLivre?.trim();
    if (!texto) {
      return Promise.reject(
        new BadRequestException({
          campo: 'textoLivre',
          motivo: 'Informe as medidas em texto livre',
        }),
      );
    }

    const comodos = this.extrairComodos(texto);
    if (comodos.length === 0) {
      return Promise.reject(
        new BadRequestException({
          campo: 'textoLivre',
          motivo:
            'Não foi possível identificar cômodos ou medidas no texto informado. Reescreva informando dimensões (ex.: "2 cômodos de 3x3 e outro de 7x9").',
        }),
      );
    }

    return Promise.resolve({
      comodos,
      tipoAcabamentoInferido: this.inferirAcabamento(texto),
      provedor: 'heuristico',
    });
  }

  private extrairComodos(texto: string): ComodoIdentificado[] {
    const comodos: ComodoIdentificado[] = [];
    const normalizado = texto
      .replace(/,/g, '.')
      .replace(/×/g, 'x')
      .replace(/\s+/g, ' ');

    const padraoQuantidade =
      /(\d+)\s*(?:c[oô]modos?|ambientes?|salas?|quartos?)\s*(?:de\s+)?(\d+(?:\.\d+)?)\s*[xX]\s*(\d+(?:\.\d+)?)/gi;

    const padraoNome =
      /(?:(sala|quarto|cozinha|banheiro|escrit[oó]rio|varanda|garagem|c[oô]modo|ambiente)\s*(?:casal|solteiro|social|de\s+estar)?\s*(?:de\s+)?)(\d+(?:\.\d+)?)\s*[xX]\s*(\d+(?:\.\d+)?)/gi;

    const padraoAvulso =
      /(?:^|[^\d.])(\d+(?:\.\d+)?)\s*[xX]\s*(\d+(?:\.\d+)?)(?!\s*[xX])/g;

    const spansCobertos: Array<{ inicio: number; fim: number }> = [];

    let match: RegExpExecArray | null;
    while ((match = padraoQuantidade.exec(normalizado)) !== null) {
      const qtd = Number(match[1]);
      const largura = Number(match[2]);
      const comprimento = Number(match[3]);
      if (!this.dimensaoValida(largura, comprimento) || qtd < 1) {
        continue;
      }
      spansCobertos.push({
        inicio: match.index,
        fim: match.index + match[0].length,
      });
      for (let i = 0; i < qtd; i++) {
        comodos.push(
          new ComodoIdentificado({
            nome: `Cômodo ${comodos.length + 1}`,
            larguraM: largura,
            comprimentoM: comprimento,
          }),
        );
      }
    }

    while ((match = padraoNome.exec(normalizado)) !== null) {
      if (this.estaCoberto(match.index, match[0].length, spansCobertos)) {
        continue;
      }
      const nome = this.capitalizar(match[1]);
      const largura = Number(match[2]);
      const comprimento = Number(match[3]);
      if (!this.dimensaoValida(largura, comprimento)) {
        continue;
      }
      spansCobertos.push({
        inicio: match.index,
        fim: match.index + match[0].length,
      });
      comodos.push(
        new ComodoIdentificado({
          nome,
          larguraM: largura,
          comprimentoM: comprimento,
        }),
      );
    }

    while ((match = padraoAvulso.exec(normalizado)) !== null) {
      if (this.estaCoberto(match.index, match[0].length, spansCobertos)) {
        continue;
      }
      const largura = Number(match[1]);
      const comprimento = Number(match[2]);
      if (!this.dimensaoValida(largura, comprimento)) {
        continue;
      }
      if (largura > 50 || comprimento > 50) {
        continue;
      }
      spansCobertos.push({
        inicio: match.index,
        fim: match.index + match[0].length,
      });
      comodos.push(
        new ComodoIdentificado({
          nome: `Cômodo ${comodos.length + 1}`,
          larguraM: largura,
          comprimentoM: comprimento,
        }),
      );
    }

    return comodos;
  }

  private inferirAcabamento(texto: string): string | null {
    const lower = texto.toLowerCase();
    if (lower.includes('amadeirado') || lower.includes('madeira')) {
      return 'PVC Amadeirado';
    }
    if (lower.includes('branco') || lower.includes('pvc')) {
      return 'PVC Branco';
    }
    return null;
  }

  private dimensaoValida(largura: number, comprimento: number): boolean {
    return (
      Number.isFinite(largura) &&
      Number.isFinite(comprimento) &&
      largura > 0 &&
      comprimento > 0
    );
  }

  private estaCoberto(
    inicio: number,
    comprimento: number,
    spans: Array<{ inicio: number; fim: number }>,
  ): boolean {
    const fim = inicio + comprimento;
    return spans.some((s) => inicio < s.fim && fim > s.inicio);
  }

  private capitalizar(valor: string): string {
    if (!valor) {
      return 'Cômodo';
    }
    return valor.charAt(0).toUpperCase() + valor.slice(1).toLowerCase();
  }
}
