import { TypeOrmModule } from '@nestjs/typeorm';
import {
  AgendamentoEntity,
  CalculoMateriaisEntity,
  ComodoCalculoEntity,
  ItemCalculoEntity,
  ItemEstoqueEntity,
  ItemOrcamentoEntity,
  MaterialAgendamentoEntity,
  MovimentacaoEstoqueEntity,
  OrcamentoEntity,
  OrcamentoHistoricoEntity,
  ProdutoEntity,
  ProdutoHistoricoEntity,
  UsuarioEntity,
} from '../../src/entities';

/**
 * TypeORM em SQLite memória para testes unitários que usam repositories reais.
 */
export const TypeOrmTestModule = TypeOrmModule.forRoot({
  type: 'better-sqlite3',
  database: ':memory:',
  dropSchema: true,
  synchronize: true,
  entities: [
    UsuarioEntity,
    ProdutoEntity,
    ProdutoHistoricoEntity,
    ItemEstoqueEntity,
    MovimentacaoEstoqueEntity,
    CalculoMateriaisEntity,
    ComodoCalculoEntity,
    ItemCalculoEntity,
    OrcamentoEntity,
    ItemOrcamentoEntity,
    OrcamentoHistoricoEntity,
    AgendamentoEntity,
    MaterialAgendamentoEntity,
  ],
});
