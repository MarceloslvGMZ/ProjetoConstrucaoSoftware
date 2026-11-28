import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity({ name: 'orcamento' })
export class OrcamentoEntity {
  @PrimaryColumn({ type: 'varchar', length: 36 })
  id!: string;

  @Column({ type: 'int', unique: true })
  numero!: number;

  @Column({ name: 'calculo_materiais_id', type: 'varchar', length: 36 })
  calculoMateriaisId!: string;

  @Column({ name: 'cliente_nome', type: 'varchar', length: 180 })
  clienteNome!: string;

  @Column({
    name: 'cliente_telefone',
    type: 'varchar',
    length: 40,
    nullable: true,
  })
  clienteTelefone!: string | null;

  @Column({ name: 'cliente_endereco_obra', type: 'text' })
  clienteEnderecoObra!: string;

  @Column({
    name: 'cliente_cpf_cnpj',
    type: 'varchar',
    length: 20,
    nullable: true,
  })
  clienteCpfCnpj!: string | null;

  @Column({ name: 'tipo_servico', type: 'varchar', length: 120 })
  tipoServico!: string;

  @Column({ name: 'descricao_obra', type: 'text' })
  descricaoObra!: string;

  @Column({ name: 'valor_materiais', type: 'decimal', precision: 12, scale: 2 })
  valorMateriais!: string;

  @Column({
    name: 'valor_mao_de_obra',
    type: 'decimal',
    precision: 12,
    scale: 2,
  })
  valorMaoDeObra!: string;

  @Column({
    name: 'valor_desconto',
    type: 'decimal',
    precision: 12,
    scale: 2,
    default: 0,
  })
  valorDesconto!: string;

  @Column({ name: 'valor_total', type: 'decimal', precision: 12, scale: 2 })
  valorTotal!: string;

  @Column({ name: 'validade_dias', type: 'int', default: 15 })
  validadeDias!: number;

  @Column({ name: 'data_validade', type: 'timestamp' })
  dataValidade!: Date;

  @Column({ type: 'varchar', length: 20 })
  situacao!: string;

  @Column({ name: 'possui_agendamento', type: 'boolean', default: false })
  possuiAgendamento!: boolean;

  @Column({ name: 'data_emissao', type: 'timestamp', nullable: true })
  dataEmissao!: Date | null;

  @Column({ name: 'criado_por_id', type: 'varchar', length: 36 })
  criadoPorId!: string;

  @Column({ name: 'criado_por_nome', type: 'varchar', length: 120 })
  criadoPorNome!: string;

  @Column({ name: 'criado_em', type: 'timestamp' })
  criadoEm!: Date;

  @Column({ name: 'atualizado_em', type: 'timestamp' })
  atualizadoEm!: Date;
}
