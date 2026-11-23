import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity({ name: 'item_calculo' })
export class ItemCalculoEntity {
  @PrimaryColumn({ type: 'varchar', length: 36 })
  id!: string;

  @Column({ name: 'calculo_id', type: 'varchar', length: 36 })
  calculoId!: string;

  @Column({ name: 'produto_id', type: 'varchar', length: 36 })
  produtoId!: string;

  @Column({ name: 'produto_codigo', type: 'varchar', length: 40 })
  produtoCodigo!: string;

  @Column({ type: 'varchar', length: 255 })
  descricao!: string;

  @Column({ name: 'papel_calculo', type: 'varchar', length: 30 })
  papelCalculo!: string;

  @Column({ type: 'decimal', precision: 12, scale: 3 })
  quantidade!: string;

  @Column({ type: 'varchar', length: 20 })
  unidade!: string;

  @Column({
    name: 'valor_unitario_estimado',
    type: 'decimal',
    precision: 12,
    scale: 2,
  })
  valorUnitarioEstimado!: string;

  @Column({ name: 'valor_total', type: 'decimal', precision: 12, scale: 2 })
  valorTotal!: string;
}
