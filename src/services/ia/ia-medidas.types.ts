import { ComodoIdentificado } from '../../models/calculo-materiais/calculo-materiais.model';

export interface InterpretacaoMedidasResultado {
  comodos: ComodoIdentificado[];
  tipoAcabamentoInferido: string | null;
  /** Identifica qual provedor gerou a interpretação (debug/auditoria). */
  provedor: 'openrouter' | 'heuristico';
}

/**
 * Contrato dos provedores de interpretação de medidas (CU05).
 */
export interface IaMedidasProvider {
  readonly nome: 'openrouter' | 'heuristico';
  interpretar(textoLivre: string): Promise<InterpretacaoMedidasResultado>;
}
