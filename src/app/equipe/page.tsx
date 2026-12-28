import { redirect } from 'next/navigation';
import { getStaffContext } from '@/lib/auth';
import { StaffPortalClient } from '@/components/StaffPortalClient';

export const dynamic = 'force-dynamic';

export default async function EquipePortalPage() {
  const ctx = await getStaffContext();
  if (!ctx) {
    redirect('/equipe/entrar');
  }

  return (
    <StaffPortalClient
      staffName={ctx.staff.nome}
      staffCargo={ctx.staff.cargo ?? 'Profissional'}
      staffColor={ctx.staff.corAgenda}
      companyName={ctx.company.nomeFantasia || ctx.company.razaoSocial}
    />
  );
}
