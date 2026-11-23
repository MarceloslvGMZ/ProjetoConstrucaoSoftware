import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity({ name: 'item_orcamento' })
export class ItemOrcamentoEntity {
  @PrimaryColumn({ type: 'varchar', length: 36 })
  id!: string;

  @Column({ name: 'orcamento_id', type: 'varchar', length: 36 })
  orcamentoId!: string;

  @Column({ type: 'varchar', length: 255 })
  descricao!: string;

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
