import { redirect } from 'next/navigation';
import Link from 'next/link';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { accountants } from '@/db/schema';
import { getAuthContext } from '@/lib/auth';
import { getDriveStatus } from '@/lib/storage/drive';
import { getEmailProvider } from '@/lib/notifications/email';
import { getWhatsappProvider } from '@/lib/notifications/whatsapp';
import { getActiveFiscalProvider } from '@/lib/fiscal/provider';
import { ConfiguracoesClient } from '@/components/ConfiguracoesClient';

export const dynamic = 'force-dynamic';

export default async function ConfiguracoesPage() {
  const ctx = await getAuthContext();
  if (!ctx) redirect('/login');
  if (ctx.isReadOnly) redirect('/app');

  let linkedAccountant: {
    id: string;
    codigo: string;
    nomeEscritorio: string;
    documento: string;
    crc: string | null;
    email: string;
    telefoneWhatsapp: string | null;
    cidade: string | null;
    uf: string | null;
  } | null = null;

  if (ctx.activeCompany.accountantId) {
    const db = await getDb();
    const [acc] = await db
      .select({
        id: accountants.id,
        codigo: accountants.codigo,
        nomeEscritorio: accountants.nomeEscritorio,
        documento: accountants.documento,
        crc: accountants.crc,
        email: accountants.email,
        telefoneWhatsapp: accountants.telefoneWhatsapp,
        cidade: accountants.cidade,
        uf: accountants.uf,
      })
      .from(accountants)
      .where(eq(accountants.id, ctx.activeCompany.accountantId))
      .limit(1);
    linkedAccountant = acc ?? null;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Ajustes e LGPD</h1>
          <p className="text-sm text-[#525866]">
            Dados fiscais, certificado digital A1, integrações e privacidade.
          </p>
        </div>
        <Link href="/planos" className="btn-secondary text-sm">
          Gerenciar plano ({ctx.subscription?.planName ?? 'Teste'})
        </Link>
      </div>

      <ConfiguracoesClient
        company={{
          cnpj: ctx.activeCompany.cnpj,
          razaoSocial: ctx.activeCompany.razaoSocial,
          nomeFantasia: ctx.activeCompany.nomeFantasia ?? '',
          inscricaoMunicipal: ctx.activeCompany.inscricaoMunicipal ?? '',
          cnaePrincipal: ctx.activeCompany.cnaePrincipal ?? '',
          codIbge: ctx.activeCompany.codIbge ?? '',
          regimeTributario: ctx.activeCompany.regimeTributario,
          serieRps: ctx.activeCompany.serieRps,
          proximoNumeroRps: ctx.activeCompany.proximoNumeroRps,
          aliquotaIssPadrao: ctx.activeCompany.aliquotaIssPadrao,
          ambienteFiscal: ctx.activeCompany.ambienteFiscal,
          contadorEmail: ctx.activeCompany.contadorEmail ?? '',
          contadorAutoEnviar: ctx.activeCompany.contadorAutoEnviar,
          contadorToken: ctx.activeCompany.contadorToken ?? '',
          whatsappPadrao: ctx.activeCompany.whatsappPadrao ?? '',
          pixTipoChave: ctx.activeCompany.pixTipoChave ?? 'cnpj',
          pixChave: ctx.activeCompany.pixChave ?? '',
          pixTitular: ctx.activeCompany.pixTitular ?? '',
          pixIncluirPadrao: ctx.activeCompany.pixIncluirPadrao,
          observacaoPadrao: ctx.activeCompany.observacaoPadrao ?? '',
          limiteAnualCustom: ctx.activeCompany.limiteAnualCustom ?? null,
          certificadoNome: ctx.activeCompany.certificadoNome,
          certificadoValidade: ctx.activeCompany.certificadoValidade
            ? ctx.activeCompany.certificadoValidade.toISOString()
            : null,
          temCertificado: Boolean(ctx.activeCompany.certificadoPfxEnc),
          lgpdAceitoEm: ctx.activeCompany.lgpdAceitoEm
            ? ctx.activeCompany.lgpdAceitoEm.toISOString()
            : null,
        }}
        linkedAccountant={linkedAccountant}
        integrations={{
          drive: getDriveStatus().configured,
          driveMode: getDriveStatus().authMode,
          email: getEmailProvider(),
          whatsapp: getWhatsappProvider(),
          fiscal: getActiveFiscalProvider(),
        }}
      />
    </div>
  );
}
