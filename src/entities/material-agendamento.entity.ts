import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity({ name: 'material_agendamento' })
export class MaterialAgendamentoEntity {
  @PrimaryColumn({ type: 'varchar', length: 36 })
  id!: string;

  @Column({ name: 'agendamento_id', type: 'varchar', length: 36 })
  agendamentoId!: string;

  @Column({ type: 'varchar', length: 255 })
  descricao!: string;

  @Column({ type: 'decimal', precision: 12, scale: 3 })
  quantidade!: string;

  @Column({ type: 'varchar', length: 20 })
  unidade!: string;
}
