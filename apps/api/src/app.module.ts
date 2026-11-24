import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { buildTypeOrmOptions } from './config/database.config';
import { AgendaModule } from './modules/agenda.module';
import { AuthModule } from './modules/auth.module';
import { CalculoMateriaisModule } from './modules/calculo-materiais.module';
import { EstoqueModule } from './modules/estoque.module';
import { IndicadoresModule } from './modules/indicadores.module';
import { OrcamentoModule } from './modules/orcamento.module';
import { ProdutoModule } from './modules/produto.module';

@Module({
  imports: [
    TypeOrmModule.forRoot(buildTypeOrmOptions()),
    AuthModule,
    ProdutoModule,
    EstoqueModule,
    CalculoMateriaisModule,
    OrcamentoModule,
    AgendaModule,
    IndicadoresModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
