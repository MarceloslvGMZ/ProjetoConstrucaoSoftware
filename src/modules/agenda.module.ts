import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AgendaController } from '../controllers/agenda.controller';
import { AgendamentoEntity } from '../entities/agendamento.entity';
import { MaterialAgendamentoEntity } from '../entities/material-agendamento.entity';
import { AgendamentoRepository } from '../repositories/agendamento.repository';
import { AgendaService } from '../services/agenda.service';
import { OrcamentoModule } from './orcamento.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([AgendamentoEntity, MaterialAgendamentoEntity]),
    OrcamentoModule,
  ],
  controllers: [AgendaController],
  providers: [AgendaService, AgendamentoRepository],
  exports: [AgendaService, AgendamentoRepository],
})
export class AgendaModule {}
