import { redirect } from 'next/navigation';
import { getAuthContext } from '@/lib/auth';
import { EmpresasClient } from '@/components/EmpresasClient';

export const dynamic = 'force-dynamic';

export default async function EmpresasPage() {
  const ctx = await getAuthContext();
  if (!ctx) redirect('/login');
  if (ctx.isReadOnly) redirect('/app');

  return (
    <EmpresasClient
      companies={ctx.companies}
      activeCompanyId={ctx.activeCompany.id}
    />
  );
}
