import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CalculoMateriaisController } from '../controllers/calculo-materiais.controller';
import { CalculoMateriaisEntity } from '../entities/calculo-materiais.entity';
import { ComodoCalculoEntity } from '../entities/comodo-calculo.entity';
import { ItemCalculoEntity } from '../entities/item-calculo.entity';
import { CalculoMateriaisRepository } from '../repositories/calculo-materiais.repository';
import { CalculoMateriaisContract } from '../services/contracts/calculo-materiais.contract';
import { CalculoMateriaisService } from '../services/calculo-materiais.service';
import { HeuristicoIaMedidasProvider } from '../services/ia/heuristico-ia-medidas.provider';
import { OpenRouterIaMedidasProvider } from '../services/ia/openrouter-ia-medidas.provider';
import { IaMedidasService } from '../services/ia-medidas.service';
import { ProdutoModule } from './produto.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      CalculoMateriaisEntity,
      ComodoCalculoEntity,
      ItemCalculoEntity,
    ]),
    forwardRef(() => ProdutoModule),
  ],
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
