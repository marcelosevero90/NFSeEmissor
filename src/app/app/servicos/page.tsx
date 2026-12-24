import { eq, desc, asc } from 'drizzle-orm';
import { redirect } from 'next/navigation';
import { getDb } from '@/db';
import { servicePresets, lc116Services } from '@/db/schema';
import { getAuthContext } from '@/lib/auth';
import { ServicosClient } from '@/components/ServicosClient';

export const dynamic = 'force-dynamic';

export default async function ServicosPage() {
  const ctx = await getAuthContext();
  if (!ctx) redirect('/login');
  if (ctx.isReadOnly) redirect('/app');

  const db = await getDb();
  const [presets, catalog] = await Promise.all([
    db
      .select()
      .from(servicePresets)
      .where(eq(servicePresets.companyId, ctx.activeCompany.id))
      .orderBy(desc(servicePresets.createdAt)),
    db.select().from(lc116Services).orderBy(asc(lc116Services.codigo)),
  ]);

  return (
    <ServicosClient
      initialServices={presets.map((p) => ({
        ...p,
        createdAt: p.createdAt.toISOString(),
      }))}
      catalog={catalog}
      regimeTributario={ctx.activeCompany.regimeTributario}
    />
  );
}
