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
import { TypeOrmTestModule } from './typeorm-test.module';

export const allTestEntities = [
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
];

/** Imports TypeORM (sqlite memória) + forFeature de todas as entities. */
export const typeOrmTestImports = [
  TypeOrmTestModule,
  TypeOrmModule.forFeature(allTestEntities),
];
