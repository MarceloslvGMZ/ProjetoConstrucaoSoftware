import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity({ name: 'agendamento' })
export class AgendamentoEntity {
  @PrimaryColumn({ type: 'varchar', length: 36 })
  id!: string;

  @Column({ name: 'orcamento_id', type: 'varchar', length: 36, unique: true })
  orcamentoId!: string;

  @Column({ name: 'numero_orcamento', type: 'int' })
  numeroOrcamento!: number;

  @Column({ name: 'cliente_nome', type: 'varchar', length: 180 })
  clienteNome!: string;

  @Column({ name: 'cliente_telefone', type: 'varchar', length: 40 })
  clienteTelefone!: string;

  @Column({
    name: 'cliente_cpf_cnpj',
    type: 'varchar',
    length: 20,
    nullable: true,
  })
  clienteCpfCnpj!: string | null;

  @Column({ name: 'endereco_obra', type: 'text' })
  enderecoObra!: string;

  @Column({ name: 'tipo_servico', type: 'varchar', length: 120 })
  tipoServico!: string;

  @Column({ name: 'descricao_servico', type: 'text' })
  descricaoServico!: string;

  @Column({ name: 'valor_acordado', type: 'decimal', precision: 12, scale: 2 })
  valorAcordado!: string;

  @Column({ name: 'data_inicio', type: 'timestamptz' })
  dataInicio!: Date;

  @Column({ name: 'data_fim_previsao', type: 'timestamptz', nullable: true })
  dataFimPrevisao!: Date | null;

  @Column({ type: 'varchar', length: 30 })
  situacao!: string;

  @Column({
    name: 'equipe_ou_instalador',
    type: 'varchar',
    length: 180,
    nullable: true,
  })
  equipeOuInstalador!: string | null;

  @Column({ name: 'criado_por_id', type: 'varchar', length: 36 })
  criadoPorId!: string;

  @Column({ name: 'criado_por_nome', type: 'varchar', length: 120 })
  criadoPorNome!: string;

  @Column({ name: 'criado_em', type: 'timestamptz' })
  criadoEm!: Date;

  @Column({ name: 'atualizado_em', type: 'timestamptz' })
  atualizadoEm!: Date;
}
