import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ShieldAlert, ArrowLeft } from 'lucide-react';
import { getAuthContext } from '@/lib/auth';
import { BrandLogo } from '@/components/BrandLogo';
import { AdminClient } from '@/components/AdminClient';

export const dynamic = 'force-dynamic';

export default async function AdminPage() {
  const ctx = await getAuthContext();
  if (!ctx) {
    redirect('/login');
  }

  if (!ctx.user.isSuperAdmin) {
    return (
      <div className="min-h-dvh bg-[#f7f6f2] flex flex-col justify-center px-4 py-10">
        <div className="w-full max-w-md mx-auto">
          <div className="mb-6 text-center">
            <BrandLogo href="/app" />
          </div>
          <div className="card p-6 sm:p-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-[#fef3f2] text-[#b42318] flex items-center justify-center mx-auto">
              <ShieldAlert className="w-6 h-6" aria-hidden="true" />
            </div>
            <h1 className="text-xl font-bold text-[#14181f]">Acesso restrito</h1>
            <p className="text-sm text-[#525866] leading-relaxed">
              Esta área é exclusiva para o administrador da plataforma. Para liberar seu e-mail (<strong>{ctx.user.email}</strong>), adicione-o na variável de ambiente <code>ADMIN_EMAILS</code>.
            </p>
            <Link href="/app" className="btn-secondary w-full text-sm">
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              Voltar ao meu painel
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <AdminClient currentAdminEmail={ctx.user.email} />;
}
