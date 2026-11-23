import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OrcamentoController } from '../controllers/orcamento.controller';
import { ItemOrcamentoEntity } from '../entities/item-orcamento.entity';
import { OrcamentoEntity } from '../entities/orcamento.entity';
import { OrcamentoHistoricoEntity } from '../entities/orcamento-historico.entity';
import { OrcamentoRepository } from '../repositories/orcamento.repository';
import { OrcamentoService } from '../services/orcamento.service';
import { CalculoMateriaisModule } from './calculo-materiais.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      OrcamentoEntity,
      ItemOrcamentoEntity,
      OrcamentoHistoricoEntity,
    ]),
    forwardRef(() => CalculoMateriaisModule),
  ],
  controllers: [OrcamentoController],
  providers: [OrcamentoService, OrcamentoRepository],
  exports: [OrcamentoService, OrcamentoRepository],
})
export class OrcamentoModule {}
