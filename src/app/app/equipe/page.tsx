import { redirect } from 'next/navigation';
import { getAuthContext } from '@/lib/auth';
import { OsAgendaUpgradeGate } from '@/components/OsAgendaUpgradeGate';
import { StaffClient } from '@/components/StaffClient';

export const dynamic = 'force-dynamic';

export default async function EquipePage() {
  const ctx = await getAuthContext();
  if (!ctx) redirect('/login');
  if (ctx.isReadOnly) redirect('/app');
  if (!ctx.hasOsAgenda) {
    return <OsAgendaUpgradeGate title="Equipe e Painel exclusivo do Funcionário" />;
  }

  return (
    <StaffClient
      ownerName={ctx.user.name}
      ownerEmail={ctx.user.email}
      ownerPhone={ctx.activeCompany.whatsappPadrao || ctx.activeCompany.telefone || ''}
    />
  );
}
