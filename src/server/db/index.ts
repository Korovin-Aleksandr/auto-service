import 'server-only';

import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

import * as schema from './schema';

const globalForDb = globalThis as typeof globalThis & { pgPool?: Pool };

function createPool(databaseUrl: string) {
  const pool = new Pool({
    connectionString: databaseUrl,
    max: 20,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });
  pool.on('error', () => {
    console.error('[db] Ошибка неактивного соединения PostgreSQL.');
  });
  return pool;
}

function createDb() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is not set. Скопируйте .env.example в .env и заполните значения.');
  }

  const pool = globalForDb.pgPool ?? createPool(databaseUrl);
  if (process.env.NODE_ENV !== 'production') {
    globalForDb.pgPool = pool;
  }

  return drizzle(pool, { schema });
}

let db: ReturnType<typeof createDb> | undefined;

export function getDb() {
  return (db ??= createDb());
}

export type Transaction = Parameters<Parameters<ReturnType<typeof getDb>['transaction']>[0]>[0];
