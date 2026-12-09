import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import type { UsuarioAutenticado } from '../auth/usuario-autenticado';
import { CalcularManualDto } from '../models/calculo-materiais/calcular-manual.dto';
import {
  CalculoMateriaisResponseDto,
  OpcoesCalculadoraDto,
} from '../models/calculo-materiais/calculo-materiais-response.dto';
import { InterpretarIaDto } from '../models/calculo-materiais/interpretar-ia.dto';
import { RecalcularDto } from '../models/calculo-materiais/recalcular.dto';
import { BuscaSeletorQueryDto } from '../models/common/busca-seletor-query.dto';
import { FuncaoUsuario } from '../models/usuario/usuario.model';
import { CalculoMateriaisService } from '../services/calculo-materiais.service';

/**
 * Camada HTTP do Caso de Uso 05 – Cálculo de Materiais.
 */
@ApiTags('calculos-materiais')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(FuncaoUsuario.ADMINISTRADOR, FuncaoUsuario.VENDAS)
@Controller('calculos-materiais')
export class CalculoMateriaisController {
  constructor(
    private readonly calculoMateriaisService: CalculoMateriaisService,
  ) {}

  @Get('opcoes')
  @ApiOperation({
    summary: 'Opções da calculadora',
    description:
      'Retorna tipos de acabamento disponíveis no catálogo, margens de perda sugeridas e tarifa de instalação (R$/m²).',
  })
  @ApiOkResponse({ type: OpcoesCalculadoraDto })
  obterOpcoes() {
    return this.calculoMateriaisService.obterOpcoes();
  }

  @Get()
  @ApiOperation({
    summary: 'Listar cálculos disponíveis para orçamento',
    description:
      'Lista as estimativas já geradas para seletor com busca textual e limite configurável.',
  })
  @ApiOkResponse({
    description: 'Listagem de cálculos para seletor com itens, total e limit',
  })
  listar(@Query() filtros: BuscaSeletorQueryDto) {
    return this.calculoMateriaisService.listar(filtros);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Buscar cálculo de materiais por ID' })
  @ApiOkResponse({ type: CalculoMateriaisResponseDto })
  buscarPorId(@Param('id') id: string) {
    return this.calculoMateriaisService.buscarPorId(id);
  }

  @Post('manual')
  @ApiOperation({
    summary: 'Calcular materiais manualmente',
    description:
      'Aba Cálculo Manual: recebe largura, comprimento, tipo de acabamento e margem de perda; retorna lista de materiais e valor estimado.',
  })
  @ApiCreatedResponse({ type: CalculoMateriaisResponseDto })
  calcularManual(
    @Body() dto: CalcularManualDto,
    @CurrentUser() usuario: UsuarioAutenticado,
  ) {
    return this.calculoMateriaisService.calcularManual(dto, usuario);
  }

  @Post('ia/interpretar')
  @ApiOperation({
    summary: 'Interpretar medidas com Assistente de IA',
    description:
      'Aba Assistente de IA: interpreta texto livre, identifica cômodos/medidas e gera a estimativa de materiais.',
  })
  @ApiCreatedResponse({ type: CalculoMateriaisResponseDto })
  interpretarComIa(
    @Body() dto: InterpretarIaDto,
    @CurrentUser() usuario: UsuarioAutenticado,
  ) {
    return this.calculoMateriaisService.interpretarComIa(dto, usuario);
  }

  @Patch(':id/recalcular')
  @ApiOperation({
    summary: 'Recalcular estimativa',
    description:
      'Altera tipo de acabamento e/ou margem de perda e recalcula as quantidades (fluxos alternativos do CU05).',
  })
  @ApiOkResponse({ type: CalculoMateriaisResponseDto })
  recalcular(
    @Param('id') id: string,
    @Body() dto: RecalcularDto,
    @CurrentUser() usuario: UsuarioAutenticado,
  ) {
    return this.calculoMateriaisService.recalcular(id, dto, usuario);
  }
}
