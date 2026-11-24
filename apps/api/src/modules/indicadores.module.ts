import { Module } from '@nestjs/common';
import { IndicadoresController } from '../controllers/indicadores.controller';
import { IndicadoresService } from '../services/indicadores.service';
import { AgendaModule } from './agenda.module';
import { EstoqueModule } from './estoque.module';
import { OrcamentoModule } from './orcamento.module';
import { ProdutoModule } from './produto.module';

@Module({
  imports: [OrcamentoModule, AgendaModule, ProdutoModule, EstoqueModule],
  controllers: [IndicadoresController],
  providers: [IndicadoresService],
})
export class IndicadoresModule {}
