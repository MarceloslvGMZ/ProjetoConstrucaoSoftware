import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { UsuarioAutenticado } from '../auth/usuario-autenticado';
import {
  BuscaSeletorQueryDto,
  SeletorResultado,
  normalizarBuscaSeletor,
} from '../models/common/busca-seletor-query.dto';
import {
  PaginacaoMeta,
  calcularPaginacao,
  normalizarPaginacao,
} from '../models/common/paginacao-query.dto';
import { CreateProdutoDto } from '../models/produto/create-produto.dto';
import { ProdutoFiltroDto } from '../models/produto/produto-filtro.dto';
import {
  ProdutoAuditLogResponseDto,
  ProdutoResponseDto,
} from '../models/produto/produto-response.dto';
import {
  PapelCalculoMaterial,
  Produto,
  ProdutoAuditLog,
  SituacaoProduto,
} from '../models/produto/produto.model';
import { UpdateProdutoDto } from '../models/produto/update-produto.dto';
import { EstoqueRepository } from '../repositories/estoque.repository';
import { OrcamentoRepository } from '../repositories/orcamento.repository';
import { ProdutoRepository } from '../repositories/produto.repository';

/**
 * Camada de negócio do Caso de Uso 03 – Manter Produto.
 * Gerencia o catálogo único de produtos e materiais que serve de base para Estoque (CU04),
 * Cálculo de Materiais (CU05) e Emissão de Orçamentos (CU06).
 */
@Injectable()
export class ProdutoService {
  constructor(
    private readonly produtoRepository: ProdutoRepository,
    private readonly estoqueRepository: EstoqueRepository,
    @Optional() private readonly orcamentoRepository?: OrcamentoRepository,
  ) {}

  async criar(
    dto: CreateProdutoDto,
    usuario: UsuarioAutenticado,
  ): Promise<ProdutoResponseDto> {
    this.validarValoresNumericos(
      dto.valorUnitario,
      dto.coeficienteConsumo,
      dto.limiteMinimoEstoque,
    );
    this.validarCamposCalculo(
      dto.papelCalculo,
      dto.tipoAcabamento,
      dto.coeficienteConsumo,
    );

    const codigoNormalizado = dto.codigo.trim();
    const nomeNormalizado = dto.nome.trim();

    if (!codigoNormalizado) {
      throw new BadRequestException({
        campo: 'codigo',
        motivo: 'Código do produto é obrigatório',
      });
    }

    if (!nomeNormalizado) {
      throw new BadRequestException({
        campo: 'nome',
        motivo: 'Nome do produto é obrigatório',
      });
    }

    // RN01 / UC02 FA3: Não pode haver dois produtos com o mesmo código
    await this.garantirCodigoUnico(codigoNormalizado);

    // RN01 / UC02 FA4: Se o nome informado já existir, alertar o usuário e exigir confirmação antes de salvar
    await this.verificarAlertaNomeDuplicado(
      nomeNormalizado,
      dto.confirmarNomeDuplicado,
    );

    const agora = new Date();
    const produtoId = randomUUID();

    const logInclusao = new ProdutoAuditLog({
      dataHora: agora,
      usuarioId: usuario.id,
      usuarioNome: usuario.nome,
      acao: 'INCLUSAO',
      produtoId,
      produtoCodigo: codigoNormalizado,
      detalhes: `Produto '${nomeNormalizado}' (${codigoNormalizado}) cadastrado com valor unitário R$ ${dto.valorUnitario.toFixed(2)}`,
    });

    // UC02 R7: Todo produto novo é criado com situação Ativo
    const produto = new Produto({
      id: produtoId,
      codigo: codigoNormalizado,
      nome: nomeNormalizado,
      categoria: dto.categoria.trim(),
      unidadeMedida: dto.unidadeMedida.trim(),
      valorUnitario: dto.valorUnitario,
      limiteMinimoEstoque: dto.limiteMinimoEstoque,
      coeficienteConsumo:
        dto.coeficienteConsumo !== undefined ? dto.coeficienteConsumo : null,
      papelCalculo: dto.papelCalculo !== undefined ? dto.papelCalculo : null,
      tipoAcabamento: dto.tipoAcabamento?.trim()
        ? dto.tipoAcabamento.trim()
        : null,
      descricao: dto.descricao?.trim() ?? '',
      situacao: SituacaoProduto.ATIVO,
      historico: [logInclusao],
      criadoEm: agora,
      atualizadoEm: agora,
    });

    const salvo = await this.produtoRepository.create(produto);

    // UC02 R7: Criar o registro de estoque correspondente com saldo zero
    await this.estoqueRepository.inicializarSaldo(salvo.id, agora);

    // Log de inclusão já persiste via produto.historico no create (RN06)

    return ProdutoResponseDto.fromModel(salvo, 0);
  }

  async listar(filtros?: ProdutoFiltroDto): Promise<
    PaginacaoMeta & {
      mensagem?: string;
      produtos: ProdutoResponseDto[];
    }
  > {
    const { page, limit } = normalizarPaginacao(filtros);
    const { itens, total } =
      await this.produtoRepository.searchPaginado(filtros);

    if (total === 0) {
      const totalCatalogo = await this.produtoRepository.count();
      // UC01 FA1: Não há produtos cadastrados / UC01 FA2: Nenhum produto atende à busca/filtros
      return {
        ...calcularPaginacao(0, page, limit),
        mensagem:
          totalCatalogo === 0
            ? 'Nenhum produto cadastrado'
            : 'Nenhum produto encontrado',
        produtos: [],
      };
    }

    const produtosComSaldo = await Promise.all(
      itens.map(async (produto) => {
        const saldo = await this.estoqueRepository.obterSaldoPorProdutoId(
          produto.id,
        );
        return ProdutoResponseDto.fromModel(
          produto,
          saldo?.quantidadeAtual ?? 0,
        );
      }),
    );

    return {
      ...calcularPaginacao(total, page, limit),
      produtos: produtosComSaldo,
    };
  }

  /**
   * RN04: Lista apenas os produtos ativos para seleção em novos cálculos de materiais (CU05),
   * orçamentos (CU06) e entradas de estoque (CU04), com busca textual e limite configurável.
   */
  async listarAtivos(
    filtros?: BuscaSeletorQueryDto,
  ): Promise<SeletorResultado<ProdutoResponseDto>> {
    const { limit } = normalizarBuscaSeletor(filtros);
    const { itens, total } =
      await this.produtoRepository.buscarAtivosParaSeletor(filtros);

    const saldosMap = await this.estoqueRepository.obterSaldosPorProdutoIds(
      itens.map((p) => p.id),
    );

    return {
      itens: itens.map((produto) =>
        ProdutoResponseDto.fromModel(produto, saldosMap.get(produto.id) ?? 0),
      ),
      total,
      limit,
    };
  }

  async buscarPorId(id: string): Promise<ProdutoResponseDto> {
    const produto = await this.buscarModeloPorId(id);
    const saldo = await this.estoqueRepository.obterSaldoPorProdutoId(
      produto.id,
    );
    return ProdutoResponseDto.fromModel(produto, saldo?.quantidadeAtual ?? 0);
  }

  async buscarModeloPorId(id: string): Promise<Produto> {
    const produto = await this.produtoRepository.findById(id);
    if (!produto) {
      throw new NotFoundException(`Produto '${id}' não encontrado`);
    }
    return produto;
  }

  async atualizar(
    id: string,
    dto: UpdateProdutoDto,
    usuario: UsuarioAutenticado,
  ): Promise<ProdutoResponseDto> {
    const produto = await this.buscarModeloPorId(id);

    this.validarValoresNumericos(
      dto.valorUnitario,
      dto.coeficienteConsumo,
      dto.limiteMinimoEstoque,
    );

    const papelEfetivo =
      dto.papelCalculo !== undefined ? dto.papelCalculo : produto.papelCalculo;
    const tipoEfetivo =
      dto.tipoAcabamento !== undefined
        ? dto.tipoAcabamento
        : produto.tipoAcabamento;
    const coeficienteEfetivo =
      dto.coeficienteConsumo !== undefined
        ? dto.coeficienteConsumo
        : produto.coeficienteConsumo;
    this.validarCamposCalculo(papelEfetivo, tipoEfetivo, coeficienteEfetivo);

    if (dto.codigo !== undefined) {
      const novoCodigo = dto.codigo.trim();
      if (!novoCodigo) {
        throw new BadRequestException({
          campo: 'codigo',
          motivo: 'Código do produto não pode ser vazio',
        });
      }
      await this.garantirCodigoUnico(novoCodigo, produto.id);
      produto.codigo = novoCodigo;
    }

    if (dto.nome !== undefined) {
      const novoNome = dto.nome.trim();
      if (!novoNome) {
        throw new BadRequestException({
          campo: 'nome',
          motivo: 'Nome do produto não pode ser vazio',
        });
      }
      await this.verificarAlertaNomeDuplicado(
        novoNome,
        dto.confirmarNomeDuplicado,
        produto.id,
      );
      produto.nome = novoNome;
    }

    if (dto.categoria !== undefined) {
      const novaCategoria = dto.categoria.trim();
      if (!novaCategoria) {
        throw new BadRequestException({
          campo: 'categoria',
          motivo: 'Categoria do produto não pode ser vazia',
        });
      }
      produto.categoria = novaCategoria;
    }

    if (dto.unidadeMedida !== undefined) {
      const novaUnidade = dto.unidadeMedida.trim();
      if (!novaUnidade) {
        throw new BadRequestException({
          campo: 'unidadeMedida',
          motivo: 'Unidade de medida não pode ser vazia',
        });
      }
      produto.unidadeMedida = novaUnidade;
    }

    // RN05: A alteração do valor unitário vale apenas para usos futuros
    if (dto.valorUnitario !== undefined) {
      produto.valorUnitario = dto.valorUnitario;
    }

    if (
      dto.limiteMinimoEstoque !== undefined &&
      dto.limiteMinimoEstoque !== null
    ) {
      produto.limiteMinimoEstoque = dto.limiteMinimoEstoque;
    }

    if (dto.coeficienteConsumo !== undefined) {
      produto.coeficienteConsumo = dto.coeficienteConsumo;
    }

    if (dto.papelCalculo !== undefined) {
      produto.papelCalculo = dto.papelCalculo;
    }

    if (dto.tipoAcabamento !== undefined) {
      produto.tipoAcabamento = dto.tipoAcabamento?.trim()
        ? dto.tipoAcabamento.trim()
        : null;
    }

    if (dto.descricao !== undefined) {
      produto.descricao = dto.descricao?.trim() ?? '';
    }

    let acaoLog: 'ALTERACAO' | 'INATIVACAO' | 'REATIVACAO' = 'ALTERACAO';
    let detalhesLog = `Dados do produto '${produto.nome}' (${produto.codigo}) atualizados`;

    // UC04: Inativar e reativar produto
    if (dto.situacao !== undefined && dto.situacao !== produto.situacao) {
      produto.situacao = dto.situacao;
      if (dto.situacao === SituacaoProduto.INATIVO) {
        acaoLog = 'INATIVACAO';
        detalhesLog = `Produto '${produto.nome}' (${produto.codigo}) inativado`;
      } else {
        acaoLog = 'REATIVACAO';
        detalhesLog = `Produto '${produto.nome}' (${produto.codigo}) reativado`;
      }
    }

    const agora = new Date();
    produto.atualizadoEm = agora;

    const log = new ProdutoAuditLog({
      dataHora: agora,
      usuarioId: usuario.id,
      usuarioNome: usuario.nome,
      acao: acaoLog,
      produtoId: produto.id,
      produtoCodigo: produto.codigo,
      detalhes: detalhesLog,
    });

    produto.historico.push(log);
    await this.produtoRepository.registrarLog(log);
    const atualizado = await this.produtoRepository.update(produto);

    const saldo = await this.estoqueRepository.obterSaldoPorProdutoId(
      atualizado.id,
    );

    return ProdutoResponseDto.fromModel(
      atualizado,
      saldo?.quantidadeAtual ?? 0,
    );
  }

  async excluir(id: string, usuario: UsuarioAutenticado): Promise<void> {
    const produto = await this.buscarModeloPorId(id);

    // RN03 / UC05 R4: Um produto só pode ser excluído se não possuir movimentações de estoque
    const possuiMovimentacoes =
      await this.estoqueRepository.possuiMovimentacoes(produto.id);
    if (possuiMovimentacoes) {
      throw new BadRequestException({
        motivo:
          'Este produto não pode ser excluído pois já possui movimentações de estoque registradas. Para retirá-lo de novas seleções sem perder o histórico, inative o produto.',
        orientacao: 'Inativar produto (UC04)',
      });
    }

    // RN03 / UC05 R4: Nem estiver vinculado a algum orçamento
    const possuiVinculoOrcamento =
      await this.possuiVinculoComOrcamento(produto);
    if (possuiVinculoOrcamento) {
      throw new BadRequestException({
        motivo:
          'Este produto não pode ser excluído pois está vinculado a orçamento(s). Para retirá-lo de novas seleções sem perder o histórico, inative o produto.',
        orientacao: 'Inativar produto (UC04)',
      });
    }

    // UC05 Pós-Condição: Remove o produto e o registro de estoque de saldo zero criado no cadastro
    await this.estoqueRepository.removerSaldoProduto(produto.id);
    await this.produtoRepository.delete(produto.id);

    // UC05 R5 / RN06: Toda exclusão deve ser registrada em log
    const logExclusao = new ProdutoAuditLog({
      dataHora: new Date(),
      usuarioId: usuario.id,
      usuarioNome: usuario.nome,
      acao: 'EXCLUSAO',
      produtoId: produto.id,
      produtoCodigo: produto.codigo,
      detalhes: `Produto '${produto.nome}' (${produto.codigo}) excluído do catálogo`,
    });
    await this.produtoRepository.registrarLog(logExclusao);
  }

  async listarLogs(): Promise<ProdutoAuditLogResponseDto[]> {
    const logs = await this.produtoRepository.listarLogs();
    return logs.map((log) => ProdutoAuditLogResponseDto.fromModel(log));
  }

  private validarValoresNumericos(
    valorUnitario?: number,
    coeficienteConsumo?: number | null,
    limiteMinimoEstoque?: number,
  ): void {
    // RN02: O valor unitário deve ser maior que zero
    if (valorUnitario !== undefined && valorUnitario <= 0) {
      throw new BadRequestException({
        campo: 'valorUnitario',
        motivo: 'O valor unitário deve ser maior que zero',
      });
    }

    // RN02: O coeficiente de consumo, quando informado, não pode ser negativo
    if (
      coeficienteConsumo !== undefined &&
      coeficienteConsumo !== null &&
      coeficienteConsumo < 0
    ) {
      throw new BadRequestException({
        campo: 'coeficienteConsumo',
        motivo: 'O coeficiente de consumo não pode ser negativo',
      });
    }

    if (
      limiteMinimoEstoque !== undefined &&
      limiteMinimoEstoque !== null &&
      (!Number.isFinite(limiteMinimoEstoque) || limiteMinimoEstoque < 0)
    ) {
      throw new BadRequestException({
        campo: 'limiteMinimoEstoque',
        motivo: 'O limite mínimo de estoque não pode ser negativo',
      });
    }
  }

  /**
   * Garante pré-condições do CU05: produtos participantes do cálculo precisam
   * de coeficiente (e a régua principal precisa de tipo de acabamento).
   */
  private validarCamposCalculo(
    papelCalculo?: PapelCalculoMaterial | null,
    tipoAcabamento?: string | null,
    coeficienteConsumo?: number | null,
  ): void {
    if (!papelCalculo) {
      return;
    }

    if (coeficienteConsumo === null || coeficienteConsumo === undefined) {
      throw new BadRequestException({
        campo: 'coeficienteConsumo',
        motivo:
          'Produtos com papel no cálculo de materiais devem ter coeficiente de consumo cadastrado',
      });
    }

    if (
      papelCalculo === PapelCalculoMaterial.REGUA &&
      (!tipoAcabamento || !tipoAcabamento.trim())
    ) {
      throw new BadRequestException({
        campo: 'tipoAcabamento',
        motivo:
          'Réguas principais devem informar o tipo de acabamento (ex.: PVC Branco)',
      });
    }
  }

  private async garantirCodigoUnico(
    codigo: string,
    ignorarId?: string,
  ): Promise<void> {
    const existente = await this.produtoRepository.findByCodigo(codigo);
    if (existente && existente.id !== ignorarId) {
      throw new ConflictException({
        campo: 'codigo',
        motivo: `O código '${codigo}' já está cadastrado em outro produto`,
      });
    }
  }

  private async verificarAlertaNomeDuplicado(
    nome: string,
    confirmarNomeDuplicado?: boolean,
    ignorarId?: string,
  ): Promise<void> {
    const existente = await this.produtoRepository.findByNome(nome);
    if (existente && existente.id !== ignorarId && !confirmarNomeDuplicado) {
      throw new ConflictException({
        campo: 'nome',
        motivo: `Já existe um produto cadastrado com o nome '${nome}'. Confirme a operação para salvar mesmo assim.`,
        requerConfirmacao: true,
      });
    }
  }

  private async possuiVinculoComOrcamento(produto: Produto): Promise<boolean> {
    if (!this.orcamentoRepository) {
      return false;
    }

    const orcamentos = await this.orcamentoRepository.findAll();
    const nomeNormalizado = produto.nome.trim().toLowerCase();
    const codigoNormalizado = produto.codigo.trim().toLowerCase();

    return orcamentos.some((orcamento) =>
      orcamento.itens.some((item) => {
        const desc = item.descricao.trim().toLowerCase();
        return (
          desc === nomeNormalizado ||
          desc === codigoNormalizado ||
          desc.includes(nomeNormalizado) ||
          desc.includes(codigoNormalizado)
        );
      }),
    );
  }
}
