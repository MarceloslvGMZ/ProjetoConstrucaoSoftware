import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import type { UsuarioAutenticado } from '../auth/usuario-autenticado';
import { BuscaSeletorQueryDto } from '../models/common/busca-seletor-query.dto';
import { CreateProdutoDto } from '../models/produto/create-produto.dto';
import { ProdutoFiltroDto } from '../models/produto/produto-filtro.dto';
import {
  ProdutoAuditLogResponseDto,
  ProdutoResponseDto,
} from '../models/produto/produto-response.dto';
import { UpdateProdutoDto } from '../models/produto/update-produto.dto';
import { FuncaoUsuario } from '../models/usuario/usuario.model';
import { ProdutoService } from '../services/produto.service';

/**
 * Camada de apresentação HTTP do Caso de Uso 03 – Manter Produto.
 */
@ApiTags('produtos')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('produtos')
export class ProdutoController {
  constructor(private readonly produtoService: ProdutoService) {}

  @Post()
  @Roles(FuncaoUsuario.ADMINISTRADOR, FuncaoUsuario.VENDAS)
  @ApiOperation({
    summary: 'Cadastrar novo produto no catálogo',
    description:
      'Cria um produto com situação Ativo, inicializa seu registro de estoque com saldo zero e grava log de auditoria (UC02).',
  })
  @ApiCreatedResponse({ type: ProdutoResponseDto })
  criar(
    @Body() dto: CreateProdutoDto,
    @CurrentUser() usuario: UsuarioAutenticado,
  ) {
    return this.produtoService.criar(dto, usuario);
  }

  @Get()
  @ApiOperation({
    summary: 'Consultar produtos do catálogo com busca e filtros',
    description:
      'Permite buscar por nome ou código e filtrar por categoria e situação (Ativo ou Inativo) (UC01).',
  })
  @ApiOkResponse({
    description: 'Listagem de produtos do catálogo com total e itens',
  })
  listar(@Query() filtros: ProdutoFiltroDto) {
    return this.produtoService.listar(filtros);
  }

  @Get('ativos')
  @ApiOperation({
    summary: 'Listar produtos ativos disponíveis para seleção',
    description:
      'Retorna apenas produtos na situação Ativo para seletor com busca textual e limite configurável (RN04).',
  })
  @ApiOkResponse({
    description:
      'Listagem de produtos ativos para seletor com itens, total e limit',
  })
  listarAtivos(@Query() filtros: BuscaSeletorQueryDto) {
    return this.produtoService.listarAtivos(filtros);
  }

  @Get('logs')
  @Roles(FuncaoUsuario.ADMINISTRADOR, FuncaoUsuario.VENDAS)
  @ApiOperation({
    summary: 'Consultar histórico de logs de auditoria de produtos',
    description:
      'Lista todas as inclusões, alterações, inativações, reativações e exclusões de produtos (RN06).',
  })
  @ApiOkResponse({ type: [ProdutoAuditLogResponseDto] })
  listarLogs() {
    return this.produtoService.listarLogs();
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Visualizar detalhes completos de um produto',
    description:
      'Exibe código, nome, categoria, unidade de medida, valor unitário, coeficiente de consumo, descrição, situação e saldo atual (UC01).',
  })
  @ApiOkResponse({ type: ProdutoResponseDto })
  buscarPorId(@Param('id') id: string) {
    return this.produtoService.buscarPorId(id);
  }

  @Patch(':id')
  @Roles(FuncaoUsuario.ADMINISTRADOR, FuncaoUsuario.VENDAS)
  @ApiOperation({
    summary: 'Alterar dados cadastrais, inativar ou reativar produto',
    description:
      'Permite editar atributos do produto e alternar sua situação entre Ativo e Inativo (UC03 e UC04).',
  })
  @ApiOkResponse({ type: ProdutoResponseDto })
  atualizar(
    @Param('id') id: string,
    @Body() dto: UpdateProdutoDto,
    @CurrentUser() usuario: UsuarioAutenticado,
  ) {
    return this.produtoService.atualizar(id, dto, usuario);
  }

  @Delete(':id')
  @Roles(FuncaoUsuario.ADMINISTRADOR, FuncaoUsuario.VENDAS)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Excluir produto do catálogo',
    description:
      'Permitido apenas se o produto não possuir movimentações de estoque nem vínculo com orçamentos (UC05 / RN03).',
  })
  @ApiNoContentResponse({ description: 'Produto excluído com sucesso' })
  excluir(@Param('id') id: string, @CurrentUser() usuario: UsuarioAutenticado) {
    return this.produtoService.excluir(id, usuario);
  }
}
