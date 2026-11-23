import { TypeOrmModuleOptions } from '@nestjs/typeorm';

/**
 * Configuração TypeORM.
 * - Produção/Railway: DATABASE_URL (Postgres)
 * - Testes: TYPEORM_TYPE=sqlite (memória)
 * - TYPEORM_SYNC=true cria/atualiza schema (usar só na 1ª subida ou em dev)
 */
export function buildTypeOrmOptions(): TypeOrmModuleOptions {
  const isSqlite =
    process.env.TYPEORM_TYPE === 'sqlite' ||
    process.env.NODE_ENV === 'test';

  const synchronize =
    process.env.TYPEORM_SYNC === 'true' ||
    process.env.TYPEORM_SYNC === '1' ||
    isSqlite;

  if (isSqlite) {
    return {
      type: 'better-sqlite3',
      database: process.env.TYPEORM_DATABASE ?? ':memory:',
      autoLoadEntities: true,
      synchronize: true,
    };
  }

  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      'DATABASE_URL não definida. Configure a variável de ambiente (ex.: Postgres do Railway).',
    );
  }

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
