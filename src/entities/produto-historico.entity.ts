import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity({ name: 'produto_historico' })
export class ProdutoHistoricoEntity {
  @PrimaryColumn({ type: 'varchar', length: 36 })
  id!: string;

  @Column({ name: 'produto_id', type: 'varchar', length: 36 })
  produtoId!: string;

  @Column({ name: 'usuario_id', type: 'varchar', length: 36 })
  usuarioId!: string;

  @Column({ name: 'data_hora', type: 'timestamptz' })
  dataHora!: Date;

  @Column({ name: 'usuario_nome', type: 'varchar', length: 120 })
  usuarioNome!: string;

  @Column({ type: 'varchar', length: 30 })
  acao!: string;

  @Column({ name: 'produto_codigo', type: 'varchar', length: 40 })
  produtoCodigo!: string;

  @Column({ type: 'text', nullable: true })
  detalhes!: string | null;
}
