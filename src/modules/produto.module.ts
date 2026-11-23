import { Module, forwardRef } from '@nestjs/common';
import { ProdutoController } from '../controllers/produto.controller';
import { EstoqueRepository } from '../repositories/estoque.repository';
import { ProdutoRepository } from '../repositories/produto.repository';
import { ProdutoService } from '../services/produto.service';
import { OrcamentoModule } from './orcamento.module';

/**
 * Módulo encapsulado do Caso de Uso 03 – Manter Produto.
 */
@Module({
  imports: [forwardRef(() => OrcamentoModule)],
  controllers: [ProdutoController],
  providers: [ProdutoService, ProdutoRepository, EstoqueRepository],
  exports: [ProdutoService, ProdutoRepository, EstoqueRepository],
})
export class ProdutoModule {}
