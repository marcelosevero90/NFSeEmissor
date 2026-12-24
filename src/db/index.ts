import path from 'node:path';
import fs from 'node:fs';
import { drizzle as drizzlePg, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema';
import { INIT_DDL } from './init-sql';
import { runSeed } from './seed';

export type AppDatabase = NodePgDatabase<typeof schema>;

export type DbMode = 'postgres' | 'pglite_disk' | 'pglite_memory';

type GlobalDbState = {
  db?: AppDatabase;
  initPromise?: Promise<AppDatabase>;
  mode?: DbMode;
};

const g = globalThis as unknown as { __seloNfsDb?: GlobalDbState };
if (!g.__seloNfsDb) {
  g.__seloNfsDb = {};
}

export function resolvePostgresUrl(): string | null {
  const candidates = [
    process.env.DATABASE_URL,
    process.env.POSTGRES_URL,
    process.env.POSTGRES_PRISMA_URL,
    process.env.POSTGRES_URL_NON_POOLING,
    process.env.DATABASE_URL_UNPOOLED,
  ];
  for (const val of candidates) {
    const trimmed = val?.trim();
    if (trimmed) return trimmed;
  }
  return null;
}

function sanitizePostgresUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    u.searchParams.delete('channel_binding');
    return u.toString();
  } catch {
    return rawUrl;
  }
}

export function getDbMode(): DbMode {
  if (resolvePostgresUrl()) return 'postgres';
  return process.env.VERCEL === '1' ? 'pglite_memory' : 'pglite_disk';
}

function splitSqlStatements(ddl: string): string[] {
  return ddl
    .split(';')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

async function initDatabase(): Promise<AppDatabase> {
  const databaseUrl = resolvePostgresUrl();

  if (databaseUrl) {
    const isLocal =
      databaseUrl.includes('localhost') || databaseUrl.includes('127.0.0.1');
    const cleanUrl = sanitizePostgresUrl(databaseUrl);
    const pool = new Pool({
      connectionString: cleanUrl,
      max: 5,
      idleTimeoutMillis: 10000,
      ssl: isLocal ? undefined : { rejectUnauthorized: false },
    });
    const db = drizzlePg(pool, { schema });
    const statements = splitSqlStatements(INIT_DDL);
    for (const stmt of statements) {
      await pool.query(stmt);
    }
    await runSeed(db);
    g.__seloNfsDb!.mode = 'postgres';
    g.__seloNfsDb!.db = db;
    return db;
  }

  // Fallback sem DATABASE_URL: import dinâmico do PGlite (não carrega WASM quando Postgres está configurado)
  const [{ PGlite }, { drizzle: drizzlePglite }] = await Promise.all([
    import('@electric-sql/pglite'),
    import('drizzle-orm/pglite'),
  ]);

  let client: InstanceType<typeof PGlite>;
  if (process.env.VERCEL === '1') {
    // Na Vercel o sistema de arquivos /var/task é somente leitura: usa memória para não dar crash EROFS
    client = new PGlite();
    g.__seloNfsDb!.mode = 'pglite_memory';
  } else {
    const dataDir = path.join(process.cwd(), '.local-pgdata');
    fs.mkdirSync(dataDir, { recursive: true });
    client = new PGlite(dataDir);
    g.__seloNfsDb!.mode = 'pglite_disk';
  }

  await client.waitReady;
  await client.exec(INIT_DDL);
  const db = drizzlePglite(client, { schema }) as unknown as AppDatabase;
  await runSeed(db);
  g.__seloNfsDb!.db = db;
  return db;
}

export async function getDb(): Promise<AppDatabase> {
  if (g.__seloNfsDb?.db) {
    return g.__seloNfsDb.db;
  }
  if (!g.__seloNfsDb!.initPromise) {
    g.__seloNfsDb!.initPromise = initDatabase().catch((err) => {
      g.__seloNfsDb!.initPromise = undefined;
      throw err;
    });
  }
  return g.__seloNfsDb!.initPromise;
}
