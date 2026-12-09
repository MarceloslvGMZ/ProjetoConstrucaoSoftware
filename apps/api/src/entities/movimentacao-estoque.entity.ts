import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity({ name: 'movimentacao_estoque' })
export class MovimentacaoEstoqueEntity {
  @PrimaryColumn({ type: 'varchar', length: 36 })
  id!: string;

  @Column({ type: 'varchar', length: 40, unique: true })
  codigo!: string;

  @Column({ name: 'produto_id', type: 'varchar', length: 36 })
  produtoId!: string;

  @Column({ name: 'produto_codigo', type: 'varchar', length: 40 })
  produtoCodigo!: string;

  @Column({ name: 'produto_nome', type: 'varchar', length: 180 })
  produtoNome!: string;

  @Column({ name: 'unidade_medida', type: 'varchar', length: 20 })
  unidadeMedida!: string;

  @Column({ type: 'varchar', length: 20 })
  tipo!: string;

  @Column({ type: 'varchar', length: 80 })
  motivo!: string;

  @Column({ name: 'tipo_ajuste', type: 'varchar', length: 20, nullable: true })
  tipoAjuste!: string | null;

  @Column({ type: 'decimal', precision: 12, scale: 3 })
  quantidade!: string;

  @Column({ name: 'saldo_anterior', type: 'decimal', precision: 12, scale: 3 })
  saldoAnterior!: string;

  @Column({ name: 'saldo_posterior', type: 'decimal', precision: 12, scale: 3 })
  saldoPosterior!: string;

  @Column({ type: 'varchar', length: 60, nullable: true })
  lote!: string | null;

  @Column({
    name: 'saldo_lote_anterior',
    type: 'decimal',
    precision: 12,
    scale: 3,
    nullable: true,
  })
  saldoLoteAnterior!: string | null;

  @Column({
    name: 'saldo_lote_posterior',
    type: 'decimal',
    precision: 12,
    scale: 3,
    nullable: true,
  })
  saldoLotePosterior!: string | null;

  @Column({ type: 'timestamp' })
  data!: Date;

  @Column({ name: 'usuario_responsavel_id', type: 'varchar', length: 36 })
  usuarioResponsavelId!: string;

  @Column({ name: 'usuario_responsavel_nome', type: 'varchar', length: 120 })
  usuarioResponsavelNome!: string;

  @Column({ type: 'text', nullable: true })
  observacao!: string | null;

  @Column({ type: 'text', nullable: true })
  justificativa!: string | null;

  @Column({
    name: 'movimentacao_origem_id',
    type: 'varchar',
    length: 36,
    nullable: true,
  })
  movimentacaoOrigemId!: string | null;

  @Column({ name: 'criado_em', type: 'timestamp' })
  criadoEm!: Date;
}
