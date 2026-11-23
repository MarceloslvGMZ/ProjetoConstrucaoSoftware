import { Module, forwardRef } from '@nestjs/common';
import { OrcamentoController } from '../controllers/orcamento.controller';
import { OrcamentoRepository } from '../repositories/orcamento.repository';
import { OrcamentoService } from '../services/orcamento.service';
import { CalculoMateriaisModule } from './calculo-materiais.module';

/**
 * Módulo encapsulado do Caso de Uso 06 – Emitir Orçamento.
 */
@Module({
  imports: [forwardRef(() => CalculoMateriaisModule)],
  controllers: [OrcamentoController],
  providers: [OrcamentoService, OrcamentoRepository],
  exports: [OrcamentoService, OrcamentoRepository],
})
export class OrcamentoModule {}
