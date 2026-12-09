import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity({ name: 'calculo_materiais' })
export class CalculoMateriaisEntity {
  @PrimaryColumn({ type: 'varchar', length: 36 })
  id!: string;

  @Column({ type: 'varchar', length: 120, nullable: true })
  nome!: string | null;

  @Column({ type: 'varchar', length: 20 })
  origem!: string;

  @Column({ name: 'tipo_acabamento', type: 'varchar', length: 80 })
  tipoAcabamento!: string;

  @Column({
    name: 'margem_perda_percentual',
    type: 'decimal',
    precision: 8,
    scale: 2,
  })
  margemPerdaPercentual!: string;

  @Column({ name: 'area_total_m2', type: 'decimal', precision: 12, scale: 4 })
  areaTotalM2!: string;

  @Column({
    name: 'perimetro_total_m',
    type: 'decimal',
    precision: 12,
    scale: 4,
  })
  perimetroTotalM!: string;

  @Column({ name: 'texto_livre_original', type: 'text', nullable: true })
  textoLivreOriginal!: string | null;

  @Column({ name: 'valor_materiais', type: 'decimal', precision: 12, scale: 2 })
  valorMateriais!: string;

  @Column({
    name: 'valor_instalacao_estimada',
    type: 'decimal',
    precision: 12,
    scale: 2,
  })
  valorInstalacaoEstimada!: string;

  @Column({
    name: 'valor_estimado_total',
    type: 'decimal',
    precision: 12,
    scale: 2,
  })
  valorEstimadoTotal!: string;

  @Column({ name: 'tipo_servico', type: 'varchar', length: 120 })
  tipoServico!: string;

  @Column({ name: 'descricao_ambientes', type: 'text' })
  descricaoAmbientes!: string;

  @Column({ name: 'criado_por_id', type: 'varchar', length: 36 })
  criadoPorId!: string;

  @Column({ name: 'criado_por_nome', type: 'varchar', length: 120 })
  criadoPorNome!: string;

  @Column({ name: 'data_calculo', type: 'timestamp' })
  dataCalculo!: Date;
}
