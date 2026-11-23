import { Module, forwardRef } from '@nestjs/common';
import { CalculoMateriaisController } from '../controllers/calculo-materiais.controller';
import { CalculoMateriaisRepository } from '../repositories/calculo-materiais.repository';
import { CalculoMateriaisContract } from '../services/contracts/calculo-materiais.contract';
import { CalculoMateriaisService } from '../services/calculo-materiais.service';
import { HeuristicoIaMedidasProvider } from '../services/ia/heuristico-ia-medidas.provider';
import { OpenRouterIaMedidasProvider } from '../services/ia/openrouter-ia-medidas.provider';
import { IaMedidasService } from '../services/ia-medidas.service';
import { ProdutoModule } from './produto.module';

/**
 * Módulo do Caso de Uso 05 – Cálculo de Materiais.
 * Exporta o contrato consumido pelo CU06 (Emitir Orçamento).
 */
@Module({
  imports: [forwardRef(() => ProdutoModule)],
  controllers: [CalculoMateriaisController],
  providers: [
    CalculoMateriaisService,
    CalculoMateriaisRepository,
    IaMedidasService,
    OpenRouterIaMedidasProvider,
    HeuristicoIaMedidasProvider,
    {
      provide: CalculoMateriaisContract,
      useExisting: CalculoMateriaisService,
    },
  ],
  exports: [CalculoMateriaisService, CalculoMateriaisContract],
})
export class CalculoMateriaisModule {}
