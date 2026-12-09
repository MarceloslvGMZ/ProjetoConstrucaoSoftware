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
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import type { UsuarioAutenticado } from '../auth/usuario-autenticado';
import { BuscaSeletorQueryDto } from '../models/common/busca-seletor-query.dto';
import { EstoqueFiltroDto } from '../models/estoque/estoque-filtro.dto';
import {
  MovimentacaoEstoqueResponseDto,
  OpcaoProdutoEstoqueDto,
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
      'Exibe de forma paginada para cada produto a quantidade atual disponível em estoque, detalhamento por lote, limite mínimo e status (Em estoque, Estoque baixo, Sem estoque), com busca por nome/código e filtro de alerta (UC01).',
  })
  @ApiOkResponse({
    description:
      'Listagem paginada de produtos e seus saldos atuais em estoque',
  })
  consultarEstoque(@Query() filtros: EstoqueFiltroDto) {
    return this.estoqueService.consultarEstoque(filtros);
  }

  @Get('produtos-opcoes')
  @ApiOperation({
    summary: 'Listar opções de produtos para seletores de estoque',
    description:
      'Retorna produtos cadastrados (ativos e inativos) com saldo consolidado para seletor com busca textual e limite configurável.',
  })
  @ApiOkResponse({
    description:
      'Listagem de opções de produtos de estoque para seletor com itens, total e limit',
  })
  listarOpcoesProdutos(@Query() filtros: BuscaSeletorQueryDto) {
    return this.estoqueService.listarOpcoesProdutos(filtros);
  }

  @Get('movimentacoes')
  @ApiOperation({
    summary: 'Consultar histórico de movimentações de estoque',
    description:
      'Lista as movimentações de entrada, saída e ajuste de forma paginada da mais recente para a mais antiga, com código sequencial (MOV-001) e filtros por produto, tipo, lote e período (UC05).',
  })
  @ApiOkResponse({
    description: 'Histórico paginado de movimentações (somente leitura)',
  })
  consultarHistorico(@Query() filtros: HistoricoMovimentacaoFiltroDto) {
    return this.estoqueService.consultarHistorico(filtros);
  }

  @Get(':produtoId')
  @ApiOperation({
    summary: 'Consultar saldo disponível de um produto específico',
    description:
      'Retorna a quantidade atual disponível, detalhamento de lotes, limite mínimo e a unidade de medida do produto selecionado (UC01 / UC03).',
  })
  @ApiOkResponse({ type: SaldoEstoqueResponseDto })
  consultarSaldoProduto(@Param('produtoId') produtoId: string) {
    return this.estoqueService.consultarSaldoProduto(produtoId);
  }

  @Post('entradas')
  @ApiOperation({
    summary: 'Registrar entrada de produtos no estoque',
    description:
      'Registra reposição ou compra de um produto ativo (com lote opcional) e soma automaticamente a quantidade ao saldo disponível (UC02).',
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
      'Registra uso ou consumo de um produto em um lote específico, validando saldo disponível no lote para impedir estoque negativo (UC03).',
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
      'Corrige divergências acrescentando ou reduzindo saldo de um lote por meio de nova movimentação de ajuste, preservando o histórico anterior (UC04).',
  })
  @ApiCreatedResponse({ type: MovimentacaoEstoqueResponseDto })
  registrarAjuste(
    @Body() dto: RegistrarAjusteEstoqueDto,
    @CurrentUser() usuario: UsuarioAutenticado,
  ) {
    return this.estoqueService.registrarAjuste(dto, usuario);
  }
}
