import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity({ name: 'item_estoque_lote' })
export class ItemEstoqueLoteEntity {
  @PrimaryColumn({ name: 'produto_id', type: 'varchar', length: 36 })
  produtoId!: string;

  @PrimaryColumn({ type: 'varchar', length: 60 })
  lote!: string;

  @Column({
    name: 'quantidade_atual',
    type: 'decimal',
    precision: 12,
    scale: 3,
    default: 0,
  })
  quantidadeAtual!: string;

  @Column({ name: 'atualizado_em', type: 'timestamp' })
  atualizadoEm!: Date;
}
