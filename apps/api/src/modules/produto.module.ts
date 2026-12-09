import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProdutoController } from '../controllers/produto.controller';
import { ItemEstoqueEntity } from '../entities/item-estoque.entity';
import { ItemEstoqueLoteEntity } from '../entities/item-estoque-lote.entity';
import { MovimentacaoEstoqueEntity } from '../entities/movimentacao-estoque.entity';
import { ProdutoEntity } from '../entities/produto.entity';
import { ProdutoHistoricoEntity } from '../entities/produto-historico.entity';
import { EstoqueRepository } from '../repositories/estoque.repository';
import { ProdutoRepository } from '../repositories/produto.repository';
import { ProdutoService } from '../services/produto.service';
import { OrcamentoModule } from './orcamento.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ProdutoEntity,
      ProdutoHistoricoEntity,
      ItemEstoqueEntity,
      ItemEstoqueLoteEntity,
      MovimentacaoEstoqueEntity,
    ]),
    forwardRef(() => OrcamentoModule),
  ],
  controllers: [ProdutoController],
  providers: [ProdutoService, ProdutoRepository, EstoqueRepository],
  exports: [ProdutoService, ProdutoRepository, EstoqueRepository],
})
export class ProdutoModule {}
