import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import type { UsuarioAutenticado } from '../auth/usuario-autenticado';
import {
  MovimentacaoEstoqueResponseDto,
  SaldoEstoqueResponseDto,
} from '../models/estoque/estoque-response.dto';
import { HistoricoMovimentacaoFiltroDto } from '../models/estoque/historico-movimentacao-filtro.dto';
import { RegistrarAjusteEstoqueDto } from '../models/estoque/registrar-ajuste.dto';
import { RegistrarEntradaEstoqueDto } from '../models/estoque/registrar-entrada.dto';
import { RegistrarSaidaEstoqueDto } from '../models/estoque/registrar-saida.dto';
import { EstoqueService } from '../services/estoque.service';

/**
 * Camada de apresentação HTTP do Caso de Uso 04 – Manter Estoque.
 */
@ApiTags('estoque')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('estoque')
export class EstoqueController {
  constructor(private readonly estoqueService: EstoqueService) {}

  @Get()
  @ApiOperation({
    summary: 'Consultar estoque e saldo atual dos produtos',
    description:
      'Exibe para cada produto a quantidade atual disponível em estoque, unidade de medida e status (Em estoque, Estoque baixo, Sem estoque), com busca por nome e filtro de alerta (UC01).',
  })
  @ApiQuery({
    name: 'nome',
    required: false,
    description: 'Filtrar produtos pelo nome informado',
  })
  @ApiQuery({
    name: 'estoqueBaixo',
    required: false,
    description:
      'Se true, retorna apenas produtos com estoque abaixo do nível recomendado (ação "Ver produtos" do banner de alerta)',
  })
  @ApiOkResponse({
    description: 'Listagem de produtos e seus saldos atuais em estoque',
  })
  consultarEstoque(
    @Query('nome') nome?: string,
    @Query('busca') busca?: string,
    @Query('estoqueBaixo') estoqueBaixo?: string,
  ) {
    const apenasEstoqueBaixo =
      estoqueBaixo === 'true' || estoqueBaixo === '1';
    return this.estoqueService.consultarEstoque(
      nome ?? busca,
      apenasEstoqueBaixo,
    );
  }

  @Get('movimentacoes')
  @ApiOperation({
    summary: 'Consultar histórico de movimentações de estoque',
    description:
      'Lista as movimentações de entrada, saída e ajuste da mais recente para a mais antiga, com código sequencial (MOV-001) e filtros por produto, tipo e período (UC05).',
  })
  @ApiOkResponse({
    description: 'Histórico de movimentações (somente leitura)',
  })
  consultarHistorico(@Query() filtros: HistoricoMovimentacaoFiltroDto) {
    return this.estoqueService.consultarHistorico(filtros);
  }

  @Get(':produtoId')
  @ApiOperation({
    summary: 'Consultar saldo disponível de um produto específico',
    description:
      'Retorna a quantidade atual disponível e a unidade de medida do produto selecionado (UC01 / UC03).',
  })
  @ApiOkResponse({ type: SaldoEstoqueResponseDto })
  consultarSaldoProduto(@Param('produtoId') produtoId: string) {
    return this.estoqueService.consultarSaldoProduto(produtoId);
  }

  @Post('entradas')
  @ApiOperation({
    summary: 'Registrar entrada de produtos no estoque',
    description:
      'Registra reposição ou compra de um produto ativo e soma automaticamente a quantidade ao saldo disponível (UC02).',
  })
  @ApiCreatedResponse({ type: MovimentacaoEstoqueResponseDto })
  registrarEntrada(
    @Body() dto: RegistrarEntradaEstoqueDto,
    @CurrentUser() usuario: UsuarioAutenticado,
  ) {
    return this.estoqueService.registrarEntrada(dto, usuario);
  }

  @Post('saidas')
  @ApiOperation({
    summary: 'Registrar saída de produtos do estoque',
    description:
      'Registra uso ou consumo de um produto, validando saldo disponível para impedir estoque negativo (UC03).',
  })
  @ApiCreatedResponse({ type: MovimentacaoEstoqueResponseDto })
  registrarSaida(
    @Body() dto: RegistrarSaidaEstoqueDto,
    @CurrentUser() usuario: UsuarioAutenticado,
  ) {
    return this.estoqueService.registrarSaida(dto, usuario);
  }

  @Post('ajustes')
  @ApiOperation({
    summary: 'Registrar ajuste de estoque com justificativa obrigatória',
    description:
      'Corrige divergências acrescentando ou reduzindo saldo por meio de nova movimentação de ajuste, preservando o histórico anterior (UC04).',
  })
  @ApiCreatedResponse({ type: MovimentacaoEstoqueResponseDto })
  registrarAjuste(
    @Body() dto: RegistrarAjusteEstoqueDto,
    @CurrentUser() usuario: UsuarioAutenticado,
  ) {
    return this.estoqueService.registrarAjuste(dto, usuario);
  }
}
