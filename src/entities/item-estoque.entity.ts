import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity({ name: 'item_estoque' })
export class ItemEstoqueEntity {
  @PrimaryColumn({ name: 'produto_id', type: 'varchar', length: 36 })
  produtoId!: string;

  @Column({
    name: 'quantidade_atual',
    type: 'decimal',
    precision: 12,
    scale: 3,
    default: 0,
  })
  quantidadeAtual!: string;

  @Column({ name: 'atualizado_em', type: 'timestamptz' })
  atualizadoEm!: Date;
}
