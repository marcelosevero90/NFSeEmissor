import { NextResponse } from 'next/server';
import { getDb, getDbMode, resolvePostgresUrl } from '@/db';
import { sql } from 'drizzle-orm';

export const dynamic = 'force-dynamic';

export async function GET() {
  const hasPostgresEnv = Boolean(resolvePostgresUrl());
  const dbMode = getDbMode();
  const isVercel = process.env.VERCEL === '1';

  try {
    const db = await getDb();
    await db.execute(sql`SELECT 1`);
    return NextResponse.json({
      ok: true,
      app: 'Selo NFS',
      dbMode,
      hasPostgresEnv,
      vercel: isVercel,
      envDetected: {
        DATABASE_URL: Boolean(process.env.DATABASE_URL?.trim()),
        POSTGRES_URL: Boolean(process.env.POSTGRES_URL?.trim()),
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        app: 'Selo NFS',
        dbMode,
        hasPostgresEnv,
        vercel: isVercel,
        error: err instanceof Error ? err.message : 'Erro desconhecido ao conectar no banco.',
      },
      { status: 500 }
    );
  }
}
