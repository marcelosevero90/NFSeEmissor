import path from 'node:path';
import fs from 'node:fs';
import { drizzle as drizzlePg, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { drizzle as drizzlePglite } from 'drizzle-orm/pglite';
import { Pool } from 'pg';
import { PGlite } from '@electric-sql/pglite';
import * as schema from './schema';
import { INIT_DDL } from './init-sql';
import { runSeed } from './seed';

export type AppDatabase = NodePgDatabase<typeof schema>;

type GlobalDbState = {
  db?: AppDatabase;
  initPromise?: Promise<AppDatabase>;
  mode?: 'postgres' | 'pglite';
};

const g = globalThis as unknown as { __notaclaraDb?: GlobalDbState };
if (!g.__notaclaraDb) {
  g.__notaclaraDb = {};
}

export function getDbMode(): 'postgres' | 'pglite' {
  return process.env.DATABASE_URL?.trim() ? 'postgres' : 'pglite';
}

async function initDatabase(): Promise<AppDatabase> {
  const databaseUrl = process.env.DATABASE_URL?.trim();

  if (databaseUrl) {
    const pool = new Pool({
      connectionString: databaseUrl,
      max: 10,
      ssl: databaseUrl.includes('localhost') || databaseUrl.includes('127.0.0.1')
        ? undefined
        : { rejectUnauthorized: false },
    });
    const db = drizzlePg(pool, { schema });
    await pool.query(INIT_DDL);
    await runSeed(db);
    g.__notaclaraDb!.mode = 'postgres';
    g.__notaclaraDb!.db = db;
    return db;
  }

  // Fallback local: PostgreSQL embutido via PGlite (zero instalação)
  const dataDir = path.join(process.cwd(), '.local-pgdata');
  fs.mkdirSync(dataDir, { recursive: true });
  const client = new PGlite(dataDir);
  await client.waitReady;
  await client.exec(INIT_DDL);
  const db = drizzlePglite(client, { schema }) as unknown as AppDatabase;
  await runSeed(db);
  g.__notaclaraDb!.mode = 'pglite';
  g.__notaclaraDb!.db = db;
  return db;
}

export async function getDb(): Promise<AppDatabase> {
  if (g.__notaclaraDb?.db) {
    return g.__notaclaraDb.db;
  }
  if (!g.__notaclaraDb!.initPromise) {
    g.__notaclaraDb!.initPromise = initDatabase().catch((err) => {
      g.__notaclaraDb!.initPromise = undefined;
      throw err;
    });
  }
  return g.__notaclaraDb!.initPromise;
}
