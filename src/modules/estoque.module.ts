import { Module } from '@nestjs/common';
import { EstoqueController } from '../controllers/estoque.controller';
import { EstoqueService } from '../services/estoque.service';
import { ProdutoModule } from './produto.module';

/**
 * Módulo encapsulado do Caso de Uso 04 – Manter Estoque.
 */
@Module({
  imports: [ProdutoModule],
  controllers: [EstoqueController],
  providers: [EstoqueService],
  exports: [EstoqueService],
})
export class EstoqueModule {}
