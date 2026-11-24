import { Controller, Get, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { IndicadoresResponseDto } from '../models/indicadores/indicadores-response.dto';
import { IndicadoresService } from '../services/indicadores.service';

@ApiTags('indicadores')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('indicadores')
export class IndicadoresController {
  constructor(private readonly indicadoresService: IndicadoresService) {}

  @Get()
  @ApiOperation({
    summary: 'Indicadores consolidados da visão geral',
    description:
      'Retorna métricas do mês civil atual: orçamentos no mês, faturamento previsto (aprovados), produtos cadastrados, estoque baixo e serviços agendados (não cancelados), além dos 5 orçamentos mais recentes do período.',
  })
  @ApiOkResponse({ type: IndicadoresResponseDto })
  obter(): Promise<IndicadoresResponseDto> {
    return this.indicadoresService.obter();
  }
}
