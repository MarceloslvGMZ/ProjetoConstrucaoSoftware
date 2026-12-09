import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity({ name: 'produto' })
export class ProdutoEntity {
  @PrimaryColumn({ type: 'varchar', length: 36 })
  id!: string;

  @Column({ type: 'varchar', length: 40, unique: true })
  codigo!: string;

  @Column({ type: 'varchar', length: 180 })
  nome!: string;

  @Column({ type: 'varchar', length: 80 })
  categoria!: string;

  @Column({ name: 'unidade_medida', type: 'varchar', length: 20 })
  unidadeMedida!: string;

  @Column({ name: 'valor_unitario', type: 'decimal', precision: 12, scale: 2 })
  valorUnitario!: string;

  @Column({
    name: 'limite_minimo_estoque',
    type: 'decimal',
    precision: 12,
    scale: 3,
    default: 30,
  })
  limiteMinimoEstoque!: string;

  @Column({
    name: 'coeficiente_consumo',
    type: 'decimal',
    precision: 12,
    scale: 4,
    nullable: true,
  })
  coeficienteConsumo!: string | null;

  @Column({
    name: 'papel_calculo',
    type: 'varchar',
    length: 30,
    nullable: true,
  })
  papelCalculo!: string | null;

  @Column({
    name: 'tipo_acabamento',
    type: 'varchar',
    length: 80,
    nullable: true,
  })
  tipoAcabamento!: string | null;

  @Column({ type: 'text', default: '' })
  descricao!: string;

  @Column({ type: 'varchar', length: 20 })
  situacao!: string;

  @Column({ name: 'criado_em', type: 'timestamp' })
  criadoEm!: Date;

  @Column({ name: 'atualizado_em', type: 'timestamp' })
  atualizadoEm!: Date;
}
