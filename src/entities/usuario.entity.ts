import {
  Column,
  Entity,
  PrimaryColumn,
} from 'typeorm';

@Entity({ name: 'usuario' })
export class UsuarioEntity {
  @PrimaryColumn({ type: 'varchar', length: 36 })
  id!: string;

  @Column({ type: 'varchar', length: 120 })
  nome!: string;

  @Column({ type: 'varchar', length: 180, unique: true })
  email!: string;

  @Column({ name: 'senha_hash', type: 'varchar', length: 255 })
  senhaHash!: string;

  @Column({ type: 'varchar', length: 30 })
  funcao!: string;

  @Column({ type: 'varchar', length: 20 })
  situacao!: string;

  @Column({ name: 'tentativas_incorretas', type: 'int', default: 0 })
  tentativasIncorretas!: number;

  @Column({ name: 'bloqueado_ate', type: 'timestamptz', nullable: true })
  bloqueadoAte!: Date | null;

  @Column({ name: 'criado_em', type: 'timestamptz' })
  criadoEm!: Date;

  @Column({ name: 'atualizado_em', type: 'timestamptz' })
  atualizadoEm!: Date;
}
