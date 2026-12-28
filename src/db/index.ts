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
    let isReady = false;
    try {
      const check = await pool.query(`
        SELECT
          to_regclass('public.recurring_invoices') IS NOT NULL AS has_rec,
          to_regclass('public.accountants') IS NOT NULL AS has_acc,
          to_regclass('public.service_orders') IS NOT NULL AS has_os,
          to_regclass('public.appointments') IS NOT NULL AS has_app,
          to_regclass('public.staff_members') IS NOT NULL AS has_staff,
          to_regclass('public.platform_settings') IS NOT NULL AS has_pset,
          to_regclass('public.whatsapp_dispatch_logs') IS NOT NULL AS has_wa_logs,
          EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'accountants' AND column_name = 'password_hash'
          ) AS has_acc_auth,
          EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'companies' AND column_name = 'limite_anual_custom'
          ) AS has_v2,
          EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'subscriptions' AND column_name = 'include_os_agenda'
          ) AS has_sub_os,
          EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'plans' AND column_name = 'os_agenda_addon_cents'
          ) AS has_plan_os,
          EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'appointments' AND column_name = 'local_latitude'
          ) AS has_apt_geo,
          EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'platform_settings' AND column_name = 'whatsapp_provider'
          ) AS has_wa_gw,
          EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'companies' AND column_name = 'agenda_daily_digest_whatsapp'
          ) AS has_digest_prefs,
          (SELECT count(*)::int FROM plans) AS plans_count,
          (SELECT count(*)::int FROM lc116_services) AS lc_count
      `);
      const row = check.rows[0] as
        | {
            has_rec?: boolean;
            has_acc?: boolean;
            has_os?: boolean;
            has_app?: boolean;
            has_staff?: boolean;
            has_pset?: boolean;
            has_wa_logs?: boolean;
            has_acc_auth?: boolean;
            has_v2?: boolean;
            has_sub_os?: boolean;
            has_plan_os?: boolean;
            has_apt_geo?: boolean;
            has_wa_gw?: boolean;
            has_digest_prefs?: boolean;
            plans_count?: number;
            lc_count?: number;
          }
        | undefined;
      isReady = Boolean(
        row?.has_rec &&
          row?.has_acc &&
          row?.has_os &&
          row?.has_app &&
          row?.has_staff &&
          row?.has_pset &&
          row?.has_wa_logs &&
          row?.has_acc_auth &&
          row?.has_v2 &&
          row?.has_sub_os &&
          row?.has_plan_os &&
          row?.has_apt_geo &&
          row?.has_wa_gw &&
          row?.has_digest_prefs &&
          (row?.plans_count ?? 0) > 0 &&
          (row?.lc_count ?? 0) > 0
      );
    } catch {
      isReady = false;
    }

    if (!isReady) {
      const statements = splitSqlStatements(INIT_DDL);
      for (const stmt of statements) {
        await pool.query(stmt);
      }
      await runSeed(db);
    }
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
