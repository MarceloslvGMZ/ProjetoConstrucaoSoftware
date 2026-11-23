import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity({ name: 'comodo_calculo' })
export class ComodoCalculoEntity {
  @PrimaryColumn({ type: 'varchar', length: 36 })
  id!: string;

  @Column({ name: 'calculo_id', type: 'varchar', length: 36 })
  calculoId!: string;

  @Column({ type: 'varchar', length: 120 })
  nome!: string;

  @Column({ name: 'largura_m', type: 'decimal', precision: 12, scale: 4 })
  larguraM!: string;

  @Column({ name: 'comprimento_m', type: 'decimal', precision: 12, scale: 4 })
  comprimentoM!: string;

  @Column({ name: 'area_m2', type: 'decimal', precision: 12, scale: 4 })
  areaM2!: string;
}
