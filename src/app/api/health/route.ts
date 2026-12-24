import { NextResponse } from 'next/server';
import { getDb, getDbMode, resolvePostgresUrl } from '@/db';
import { getDriveStatus } from '@/lib/storage/drive';
import { isMercadoPagoConfigured } from '@/lib/billing/mercadopago';
import { sql } from 'drizzle-orm';

export const dynamic = 'force-dynamic';

export async function GET() {
  const hasPostgresEnv = Boolean(resolvePostgresUrl());
  const dbMode = getDbMode();
  const isVercel = process.env.VERCEL === '1';
  const drive = getDriveStatus();
  const mercadopagoConfigured = isMercadoPagoConfigured();

  try {
    const db = await getDb();
    await db.execute(sql`SELECT 1`);
    return NextResponse.json({
      ok: true,
      app: 'Selo NFS',
      dbMode,
      hasPostgresEnv,
      vercel: isVercel,
      drive,
      mercadopagoConfigured,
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
        drive,
        mercadopagoConfigured,
        error: err instanceof Error ? err.message : 'Erro desconhecido ao conectar no banco.',
      },
      { status: 500 }
    );
  }
}
