import { TypeOrmModuleOptions } from '@nestjs/typeorm';

/**
 * Configuração TypeORM — PostgreSQL via DATABASE_URL (Railway).
 *
 * TYPEORM_SYNC:
 * - omitido ou true/1 → synchronize ligado (cria tabelas na 1ª subida)
 * - false/0 → synchronize desligado (produção estável)
 */
export function buildTypeOrmOptions(): TypeOrmModuleOptions {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      'DATABASE_URL não definida. Configure a variável de ambiente (ex.: Postgres do Railway).',
    );
  }

  const syncFlag = (process.env.TYPEORM_SYNC ?? 'true').toLowerCase();
  const synchronize = syncFlag !== 'false' && syncFlag !== '0';

  return {
    type: 'postgres',
    url,
    autoLoadEntities: true,
    synchronize,
    ssl:
      process.env.DATABASE_SSL === 'true'
        ? { rejectUnauthorized: false }
        : undefined,
  };
}
