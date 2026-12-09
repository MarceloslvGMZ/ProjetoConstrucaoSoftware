import { randomUUID } from 'crypto';
import {
  Agendamento,
  AgendamentoMaterialResumo,
  SituacaoAgendamento,
} from '../models/agenda/agendamento.model';
import {
  CalculoMateriais,
  ComodoIdentificado,
  ItemMaterialCalculado,
  OrigemCalculoMateriais,
} from '../models/calculo-materiais/calculo-materiais.model';
import {
  ESTOQUE_NIVEL_RECOMENDADO_PADRAO,
  ItemEstoque,
  ItemEstoqueLote,
  MovimentacaoEstoque,
  TipoAjusteEstoque,
  TipoMovimentacaoEstoque,
  normalizarChaveLote,
} from '../models/estoque/estoque.model';
import {
  ClienteOrcamento,
  ItemOrcamentoCalculado,
  Orcamento,
  OrcamentoAuditLog,
  SituacaoOrcamento,
} from '../models/orcamento/orcamento.model';
import {
  PapelCalculoMaterial,
  Produto,
  ProdutoAuditLog,
  SituacaoProduto,
} from '../models/produto/produto.model';
import {
  FuncaoUsuario,
  SituacaoUsuario,
  Usuario,
} from '../models/usuario/usuario.model';
import { AgendamentoEntity } from '../entities/agendamento.entity';
import { CalculoMateriaisEntity } from '../entities/calculo-materiais.entity';
import { ComodoCalculoEntity } from '../entities/comodo-calculo.entity';
import { ItemCalculoEntity } from '../entities/item-calculo.entity';
import { ItemEstoqueEntity } from '../entities/item-estoque.entity';
import { ItemEstoqueLoteEntity } from '../entities/item-estoque-lote.entity';
import { ItemOrcamentoEntity } from '../entities/item-orcamento.entity';
import { MaterialAgendamentoEntity } from '../entities/material-agendamento.entity';
import { MovimentacaoEstoqueEntity } from '../entities/movimentacao-estoque.entity';
import { OrcamentoEntity } from '../entities/orcamento.entity';
import { OrcamentoHistoricoEntity } from '../entities/orcamento-historico.entity';
import { ProdutoEntity } from '../entities/produto.entity';
import { ProdutoHistoricoEntity } from '../entities/produto-historico.entity';
import { UsuarioEntity } from '../entities/usuario.entity';

export function num(value: string | number | null | undefined): number {
  if (value === null || value === undefined) return 0;
  return typeof value === 'number' ? value : Number(value);
}

export function dec(value: number | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  return String(value);
}

export function usuarioToEntity(m: Usuario): UsuarioEntity {
  const e = new UsuarioEntity();
  e.id = m.id;
  e.nome = m.nome;
  e.email = m.email;
  e.senhaHash = m.senhaHash;
  e.funcao = m.funcao;
  e.situacao = m.situacao;
  e.tentativasIncorretas = m.tentativasIncorretas;
  e.bloqueadoAte = m.bloqueadoAte;
  e.criadoEm = m.criadoEm;
  e.atualizadoEm = m.atualizadoEm;
  return e;
}

export function usuarioToModel(e: UsuarioEntity): Usuario {
  return new Usuario({
    id: e.id,
    nome: e.nome,
    email: e.email,
    senhaHash: e.senhaHash,
    funcao: e.funcao as FuncaoUsuario,
    situacao: e.situacao as SituacaoUsuario,
    tentativasIncorretas: e.tentativasIncorretas,
    bloqueadoAte: e.bloqueadoAte,
    criadoEm: e.criadoEm,
    atualizadoEm: e.atualizadoEm,
  });
}

export function produtoToEntity(m: Produto): ProdutoEntity {
  const e = new ProdutoEntity();
  e.id = m.id;
  e.codigo = m.codigo;
  e.nome = m.nome;
  e.categoria = m.categoria;
  e.unidadeMedida = m.unidadeMedida;
  e.valorUnitario = String(m.valorUnitario);
  e.limiteMinimoEstoque = String(m.limiteMinimoEstoque);
  e.coeficienteConsumo = dec(m.coeficienteConsumo);
  e.papelCalculo = m.papelCalculo;
  e.tipoAcabamento = m.tipoAcabamento;
  e.descricao = m.descricao;
  e.situacao = m.situacao;
  e.criadoEm = m.criadoEm;
  e.atualizadoEm = m.atualizadoEm;
  return e;
}

export function produtoToModel(
  e: ProdutoEntity,
  historico: ProdutoAuditLog[] = [],
): Produto {
  return new Produto({
    id: e.id,
    codigo: e.codigo,
    nome: e.nome,
    categoria: e.categoria,
    unidadeMedida: e.unidadeMedida,
    valorUnitario: num(e.valorUnitario),
    limiteMinimoEstoque:
      e.limiteMinimoEstoque !== null && e.limiteMinimoEstoque !== undefined
        ? num(e.limiteMinimoEstoque)
        : ESTOQUE_NIVEL_RECOMENDADO_PADRAO,
    coeficienteConsumo:
      e.coeficienteConsumo === null ? null : num(e.coeficienteConsumo),
    papelCalculo: e.papelCalculo as PapelCalculoMaterial | null,
    tipoAcabamento: e.tipoAcabamento,
    descricao: e.descricao,
    situacao: e.situacao as SituacaoProduto,
    historico,
    criadoEm: e.criadoEm,
    atualizadoEm: e.atualizadoEm,
  });
}

export function produtoHistoricoToEntity(
  log: ProdutoAuditLog,
  id = randomUUID(),
): ProdutoHistoricoEntity {
  const e = new ProdutoHistoricoEntity();
  e.id = id;
  e.produtoId = log.produtoId;
  e.usuarioId = log.usuarioId;
  e.dataHora = log.dataHora;
  e.usuarioNome = log.usuarioNome;
  e.acao = log.acao;
  e.produtoCodigo = log.produtoCodigo;
  e.detalhes = log.detalhes ?? null;
  return e;
}

export function produtoHistoricoToModel(
  e: ProdutoHistoricoEntity,
): ProdutoAuditLog {
  return new ProdutoAuditLog({
    dataHora: e.dataHora,
    usuarioId: e.usuarioId,
    usuarioNome: e.usuarioNome,
    acao: e.acao as ProdutoAuditLog['acao'],
    produtoId: e.produtoId,
    produtoCodigo: e.produtoCodigo,
    detalhes: e.detalhes ?? undefined,
  });
}

export function itemEstoqueToEntity(m: ItemEstoque): ItemEstoqueEntity {
  const e = new ItemEstoqueEntity();
  e.produtoId = m.produtoId;
  e.quantidadeAtual = String(m.quantidadeAtual);
  e.atualizadoEm = m.atualizadoEm;
  return e;
}

export function itemEstoqueToModel(e: ItemEstoqueEntity): ItemEstoque {
  return new ItemEstoque({
    produtoId: e.produtoId,
    quantidadeAtual: num(e.quantidadeAtual),
    atualizadoEm: e.atualizadoEm,
  });
}

export function itemEstoqueLoteToEntity(
  m: ItemEstoqueLote,
): ItemEstoqueLoteEntity {
  const e = new ItemEstoqueLoteEntity();
  e.produtoId = m.produtoId;
  e.lote = normalizarChaveLote(m.lote);
  e.quantidadeAtual = String(m.quantidadeAtual);
  e.atualizadoEm = m.atualizadoEm;
  return e;
}

export function itemEstoqueLoteToModel(
  e: ItemEstoqueLoteEntity,
): ItemEstoqueLote {
  const loteTrim = e.lote?.trim();
  return new ItemEstoqueLote({
    produtoId: e.produtoId,
    lote: loteTrim ? loteTrim : null,
    quantidadeAtual: num(e.quantidadeAtual),
    atualizadoEm: e.atualizadoEm,
  });
}

export function movimentacaoToEntity(
  m: MovimentacaoEstoque,
): MovimentacaoEstoqueEntity {
  const e = new MovimentacaoEstoqueEntity();
  e.id = m.id;
  e.codigo = m.codigo;
  e.produtoId = m.produtoId;
  e.produtoCodigo = m.produtoCodigo;
  e.produtoNome = m.produtoNome;
  e.unidadeMedida = m.unidadeMedida;
  e.tipo = m.tipo;
  e.motivo = m.motivo;
  e.tipoAjuste = m.tipoAjuste;
  e.quantidade = String(m.quantidade);
  e.saldoAnterior = String(m.saldoAnterior);
  e.saldoPosterior = String(m.saldoPosterior);
  e.lote = m.lote;
  e.saldoLoteAnterior = dec(m.saldoLoteAnterior);
  e.saldoLotePosterior = dec(m.saldoLotePosterior);
  e.data = m.data;
  e.usuarioResponsavelId = m.usuarioResponsavelId;
  e.usuarioResponsavelNome = m.usuarioResponsavelNome;
  e.observacao = m.observacao;
  e.justificativa = m.justificativa;
  e.movimentacaoOrigemId = m.movimentacaoOrigemId;
  e.criadoEm = m.criadoEm;
  return e;
}

export function movimentacaoToModel(
  e: MovimentacaoEstoqueEntity,
): MovimentacaoEstoque {
  return new MovimentacaoEstoque({
    id: e.id,
    codigo: e.codigo,
    produtoId: e.produtoId,
    produtoCodigo: e.produtoCodigo,
    produtoNome: e.produtoNome,
    unidadeMedida: e.unidadeMedida,
    tipo: e.tipo as TipoMovimentacaoEstoque,
    motivo: e.motivo,
    tipoAjuste: e.tipoAjuste as TipoAjusteEstoque | null,
    quantidade: num(e.quantidade),
    saldoAnterior: num(e.saldoAnterior),
    saldoPosterior: num(e.saldoPosterior),
    lote: e.lote ?? null,
    saldoLoteAnterior:
      e.saldoLoteAnterior === null || e.saldoLoteAnterior === undefined
        ? null
        : num(e.saldoLoteAnterior),
    saldoLotePosterior:
      e.saldoLotePosterior === null || e.saldoLotePosterior === undefined
        ? null
        : num(e.saldoLotePosterior),
    data: e.data,
    usuarioResponsavelId: e.usuarioResponsavelId,
    usuarioResponsavelNome: e.usuarioResponsavelNome,
    observacao: e.observacao,
    justificativa: e.justificativa,
    movimentacaoOrigemId: e.movimentacaoOrigemId,
    criadoEm: e.criadoEm,
  });
}

export function calculoToEntity(m: CalculoMateriais): CalculoMateriaisEntity {
  const e = new CalculoMateriaisEntity();
  e.id = m.id;
  e.nome = m.nome;
  e.origem = m.origem;
  e.tipoAcabamento = m.tipoAcabamento;
  e.margemPerdaPercentual = String(m.margemPerdaPercentual);
  e.areaTotalM2 = String(m.areaTotalM2);
  e.perimetroTotalM = String(m.perimetroTotalM);
  e.textoLivreOriginal = m.textoLivreOriginal;
  e.valorMateriais = String(m.valorMateriais);
  e.valorInstalacaoEstimada = String(m.valorInstalacaoEstimada);
  e.valorEstimadoTotal = String(m.valorEstimadoTotal);
  e.tipoServico = m.tipoServico;
  e.descricaoAmbientes = m.descricaoAmbientes;
  e.criadoPorId = m.criadoPorId;
  e.criadoPorNome = m.criadoPorNome;
  e.dataCalculo = m.dataCalculo;
  return e;
}

export function comodoToEntity(
  c: ComodoIdentificado,
  calculoId: string,
  id = randomUUID(),
): ComodoCalculoEntity {
  const e = new ComodoCalculoEntity();
  e.id = id;
  e.calculoId = calculoId;
  e.nome = c.nome;
  e.larguraM = String(c.larguraM);
  e.comprimentoM = String(c.comprimentoM);
  e.areaM2 = String(c.areaM2);
  return e;
}

export function comodoToModel(e: ComodoCalculoEntity): ComodoIdentificado {
  return new ComodoIdentificado({
    nome: e.nome,
    larguraM: num(e.larguraM),
    comprimentoM: num(e.comprimentoM),
  });
}

export function itemCalculoToEntity(
  i: ItemMaterialCalculado,
  calculoId: string,
  id = randomUUID(),
): ItemCalculoEntity {
  const e = new ItemCalculoEntity();
  e.id = id;
  e.calculoId = calculoId;
  e.produtoId = i.produtoId;
  e.produtoCodigo = i.produtoCodigo;
  e.descricao = i.descricao;
  e.papelCalculo = i.papelCalculo;
  e.quantidade = String(i.quantidade);
  e.unidade = i.unidade;
  e.valorUnitarioEstimado = String(i.valorUnitarioEstimado);
  e.valorTotal = String(i.valorTotal);
  return e;
}

export function itemCalculoToModel(
  e: ItemCalculoEntity,
): ItemMaterialCalculado {
  return new ItemMaterialCalculado({
    produtoId: e.produtoId,
    produtoCodigo: e.produtoCodigo,
    descricao: e.descricao,
    papelCalculo: e.papelCalculo as PapelCalculoMaterial,
    quantidade: num(e.quantidade),
    unidade: e.unidade,
    valorUnitarioEstimado: num(e.valorUnitarioEstimado),
  });
}

export function calculoToModel(
  e: CalculoMateriaisEntity,
  comodos: ComodoCalculoEntity[],
  itens: ItemCalculoEntity[],
): CalculoMateriais {
  return new CalculoMateriais({
    id: e.id,
    nome: e.nome ?? null,
    origem: e.origem as OrigemCalculoMateriais,
    tipoAcabamento: e.tipoAcabamento,
    margemPerdaPercentual: num(e.margemPerdaPercentual),
    comodos: comodos.map(comodoToModel),
    areaTotalM2: num(e.areaTotalM2),
    perimetroTotalM: num(e.perimetroTotalM),
    textoLivreOriginal: e.textoLivreOriginal,
    itens: itens.map(itemCalculoToModel),
    valorMateriais: num(e.valorMateriais),
    valorInstalacaoEstimada: num(e.valorInstalacaoEstimada),
    valorEstimadoTotal: num(e.valorEstimadoTotal),
    tipoServico: e.tipoServico,
    descricaoAmbientes: e.descricaoAmbientes,
    criadoPorId: e.criadoPorId,
    criadoPorNome: e.criadoPorNome,
    dataCalculo: e.dataCalculo,
  });
}

export function orcamentoToEntity(m: Orcamento): OrcamentoEntity {
  const e = new OrcamentoEntity();
  e.id = m.id;
  e.numero = m.numero;
  e.calculoMateriaisId = m.calculoMateriaisId;
  e.clienteNome = m.cliente.nome;
  e.clienteTelefone = m.cliente.telefone ?? null;
  e.clienteEnderecoObra = m.cliente.enderecoObra;
  e.clienteCpfCnpj = m.cliente.cpfCnpj ?? null;
  e.tipoServico = m.tipoServico;
  e.descricaoObra = m.descricaoObra;
  e.valorMateriais = String(m.valorMateriais);
  e.valorMaoDeObra = String(m.valorMaoDeObra);
  e.valorDesconto = String(m.valorDesconto);
  e.valorTotal = String(m.valorTotal);
  e.validadeDias = m.validadeDias;
  e.dataValidade = m.dataValidade;
  e.situacao = m.situacao;
  e.possuiAgendamento = m.possuiAgendamento;
  e.dataEmissao = m.dataEmissao;
  e.criadoPorId = m.criadoPorId;
  e.criadoPorNome = m.criadoPorNome;
  e.criadoEm = m.criadoEm;
  e.atualizadoEm = m.atualizadoEm;
  return e;
}

export function itemOrcamentoToEntity(
  i: ItemOrcamentoCalculado,
  orcamentoId: string,
  id = randomUUID(),
): ItemOrcamentoEntity {
  const e = new ItemOrcamentoEntity();
  e.id = id;
  e.orcamentoId = orcamentoId;
  e.descricao = i.descricao;
  e.quantidade = String(i.quantidade);
  e.unidade = i.unidade;
  e.valorUnitarioEstimado = String(i.valorUnitarioEstimado);
  e.valorTotal = String(i.valorTotal);
  return e;
}

export function itemOrcamentoToModel(
  e: ItemOrcamentoEntity,
): ItemOrcamentoCalculado {
  return new ItemOrcamentoCalculado({
    descricao: e.descricao,
    quantidade: num(e.quantidade),
    unidade: e.unidade,
    valorUnitarioEstimado: num(e.valorUnitarioEstimado),
    valorTotal: num(e.valorTotal),
  });
}

export function orcamentoHistoricoToEntity(
  log: OrcamentoAuditLog,
  orcamentoId: string,
  id = randomUUID(),
): OrcamentoHistoricoEntity {
  const e = new OrcamentoHistoricoEntity();
  e.id = id;
  e.orcamentoId = orcamentoId;
  e.dataHora = log.dataHora;
  e.usuarioId = log.usuarioId;
  e.usuarioNome = log.usuarioNome;
  e.acao = log.acao;
  e.detalhes = log.detalhes ?? null;
  return e;
}

export function orcamentoHistoricoToModel(
  e: OrcamentoHistoricoEntity,
): OrcamentoAuditLog {
  return new OrcamentoAuditLog({
    dataHora: e.dataHora,
    usuarioId: e.usuarioId,
    usuarioNome: e.usuarioNome,
    acao: e.acao,
    detalhes: e.detalhes ?? undefined,
  });
}

export function orcamentoToModel(
  e: OrcamentoEntity,
  itens: ItemOrcamentoEntity[],
  historico: OrcamentoHistoricoEntity[],
): Orcamento {
  return new Orcamento({
    id: e.id,
    numero: e.numero,
    calculoMateriaisId: e.calculoMateriaisId,
    cliente: new ClienteOrcamento({
      nome: e.clienteNome,
      telefone: e.clienteTelefone ?? undefined,
      enderecoObra: e.clienteEnderecoObra,
      cpfCnpj: e.clienteCpfCnpj ?? undefined,
    }),
    tipoServico: e.tipoServico,
    descricaoObra: e.descricaoObra,
    itens: itens.map(itemOrcamentoToModel),
    valorMateriais: num(e.valorMateriais),
    valorMaoDeObra: num(e.valorMaoDeObra),
    valorDesconto: num(e.valorDesconto),
    valorTotal: num(e.valorTotal),
    validadeDias: e.validadeDias,
    dataValidade: e.dataValidade,
    situacao: e.situacao as SituacaoOrcamento,
    possuiAgendamento: e.possuiAgendamento,
    dataEmissao: e.dataEmissao,
    criadoPorId: e.criadoPorId,
    criadoPorNome: e.criadoPorNome,
    historico: historico.map(orcamentoHistoricoToModel),
    criadoEm: e.criadoEm,
    atualizadoEm: e.atualizadoEm,
  });
}

export function agendamentoToEntity(m: Agendamento): AgendamentoEntity {
  const e = new AgendamentoEntity();
  e.id = m.id;
  e.orcamentoId = m.orcamentoId;
  e.numeroOrcamento = m.numeroOrcamento;
  e.clienteNome = m.clienteNome;
  e.clienteTelefone = m.clienteTelefone;
  e.clienteCpfCnpj = m.clienteCpfCnpj ?? null;
  e.enderecoObra = m.enderecoObra;
  e.tipoServico = m.tipoServico;
  e.descricaoServico = m.descricaoServico;
  e.valorAcordado = String(m.valorAcordado);
  e.dataInicio = m.dataInicio;
  e.dataFimPrevisao = m.dataFimPrevisao;
  e.situacao = m.situacao;
  e.equipeOuInstalador = m.equipeOuInstalador ?? null;
  e.criadoPorId = m.criadoPorId;
  e.criadoPorNome = m.criadoPorNome;
  e.criadoEm = m.criadoEm;
  e.atualizadoEm = m.atualizadoEm;
  return e;
}

export function materialAgendamentoToEntity(
  m: AgendamentoMaterialResumo,
  agendamentoId: string,
  id = randomUUID(),
): MaterialAgendamentoEntity {
  const e = new MaterialAgendamentoEntity();
  e.id = id;
  e.agendamentoId = agendamentoId;
  e.descricao = m.descricao;
  e.quantidade = String(m.quantidade);
  e.unidade = m.unidade;
  return e;
}

export function materialAgendamentoToModel(
  e: MaterialAgendamentoEntity,
): AgendamentoMaterialResumo {
  return new AgendamentoMaterialResumo({
    descricao: e.descricao,
    quantidade: num(e.quantidade),
    unidade: e.unidade,
  });
}

export function agendamentoToModel(
  e: AgendamentoEntity,
  materiais: MaterialAgendamentoEntity[],
): Agendamento {
  return new Agendamento({
    id: e.id,
    orcamentoId: e.orcamentoId,
    numeroOrcamento: e.numeroOrcamento,
    clienteNome: e.clienteNome,
    clienteTelefone: e.clienteTelefone,
    clienteCpfCnpj: e.clienteCpfCnpj ?? undefined,
    enderecoObra: e.enderecoObra,
    tipoServico: e.tipoServico,
    descricaoServico: e.descricaoServico,
    valorAcordado: num(e.valorAcordado),
    materiaisResumo: materiais.map(materialAgendamentoToModel),
    dataInicio: e.dataInicio,
    dataFimPrevisao: e.dataFimPrevisao,
    situacao: e.situacao as SituacaoAgendamento,
    equipeOuInstalador: e.equipeOuInstalador ?? undefined,
    criadoPorId: e.criadoPorId,
    criadoPorNome: e.criadoPorNome,
    criadoEm: e.criadoEm,
    atualizadoEm: e.atualizadoEm,
  });
}
