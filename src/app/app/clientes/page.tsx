import { eq, desc } from 'drizzle-orm';
import { redirect } from 'next/navigation';
import { getDb } from '@/db';
import { customers } from '@/db/schema';
import { getAuthContext } from '@/lib/auth';
import { ClientesClient } from '@/components/ClientesClient';

export const dynamic = 'force-dynamic';

export default async function ClientesPage() {
  const ctx = await getAuthContext();
  if (!ctx) redirect('/login');
  if (ctx.isReadOnly) redirect('/app');

  const db = await getDb();
  const rows = await db
    .select()
    .from(customers)
    .where(eq(customers.companyId, ctx.activeCompany.id))
    .orderBy(desc(customers.createdAt));

  return (
    <ClientesClient
      initialCustomers={rows.map((r) => ({
        ...r,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
      }))}
    />
  );
}
