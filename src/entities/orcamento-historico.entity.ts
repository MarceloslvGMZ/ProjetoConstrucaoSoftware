import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity({ name: 'orcamento_historico' })
export class OrcamentoHistoricoEntity {
  @PrimaryColumn({ type: 'varchar', length: 36 })
  id!: string;

  @Column({ name: 'orcamento_id', type: 'varchar', length: 36 })
  orcamentoId!: string;

  @Column({ name: 'data_hora', type: 'timestamptz' })
  dataHora!: Date;

  @Column({ name: 'usuario_id', type: 'varchar', length: 36 })
  usuarioId!: string;

  @Column({ name: 'usuario_nome', type: 'varchar', length: 120 })
  usuarioNome!: string;

  @Column({ type: 'varchar', length: 80 })
  acao!: string;

  @Column({ type: 'text', nullable: true })
  detalhes!: string | null;
}
