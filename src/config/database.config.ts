import { TypeOrmModuleOptions } from '@nestjs/typeorm';

/**
 * Configuração TypeORM — apenas PostgreSQL (Railway / DATABASE_URL).
 * TYPEORM_SYNC=true cria/atualiza tabelas (1ª subida ou dev).
 */
export function buildTypeOrmOptions(): TypeOrmModuleOptions {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      'DATABASE_URL não definida. Configure a variável de ambiente (ex.: Postgres do Railway).',
    );
  }

  const synchronize =
    process.env.TYPEORM_SYNC === 'true' || process.env.TYPEORM_SYNC === '1';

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
