'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  LayoutDashboard,
  FilePlus2,
  Users,
  BriefcaseBusiness,
  Building2,
  Settings,
  LogOut,
  CreditCard,
  ShieldCheck,
  ShieldAlert,
  Clock,
  MailWarning,
  LayoutGrid,
  MessageCircle,
  Mail,
  Headphones,
  Archive,
  CalendarClock,
  ClipboardList,
  CalendarDays,
  UsersRound,
  Menu,
  Lock,
  Rocket,
  ArrowUpRight,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { FmsBrandBadge } from './FmsBrandBadge';
import { HelpChatWidget } from './HelpChatWidget';
import { IMPULSO_VENDAS_URL } from './ImpulsoVendasPromo';
import { NativeDialog } from './NativeDialog';
import { PwaInstallButton } from './PwaInstallButton';
import { notifyNavigationStart, notifyNavigationEnd } from './NavigationProgress';
import { formatCnpj } from '@/lib/validators';
import {
  SUPPORT_WHATSAPP_DISPLAY,
  SUPPORT_WHATSAPP_URL,
  SUPPORT_EMAIL,
  SUPPORT_HOURS,
  SUPPORT_HOURS_SHORT,
} from '@/lib/support';

export interface AppShellContext {
  user: {
    id: string;
    name: string;
    email: string;
    emailVerifiedAt: string | null;
    isSuperAdmin?: boolean;
  };
  companies: Array<{
    id: string;
    cnpj: string;
    razaoSocial: string;
    nomeFantasia: string | null;
    cidade: string | null;
    uf: string | null;
    role: string;
  }>;
  activeCompany: {
    id: string;
    cnpj: string;
    razaoSocial: string;
    nomeFantasia: string | null;
    ambienteFiscal: string;
    blocked?: boolean;
    certDaysRemaining?: number | null;
  };
  subscription: {
    planName: string;
    status: string;
    monthlyLimit: number;
  } | null;
  trialDaysRemaining?: number | null;
  isSubscriptionExpired?: boolean;
  isReadOnly?: boolean;
  hasOsAgenda?: boolean;
  usageThisMonth: number;
  aiHelpAvailable?: boolean;
}

const NAV_ITEMS = [
  { href: '/app', label: 'Painel', icon: LayoutDashboard },
  { href: '/app/emitir', label: 'Emitir', icon: FilePlus2 },
  { href: '/app/ordens-servico', label: 'Ordens de Serviço', icon: ClipboardList, osAgenda: true },
  { href: '/app/agenda', label: 'Agenda', icon: CalendarDays, osAgenda: true },
  { href: '/app/equipe', label: 'Equipe', icon: UsersRound, osAgenda: true },
  { href: '/app/recorrentes', label: 'Recorrentes', icon: CalendarClock },
  { href: '/app/clientes', label: 'Clientes', icon: Users },
  { href: '/app/servicos', label: 'Serviços', icon: BriefcaseBusiness },
  { href: '/app/empresas', label: 'Empresas', icon: Building2 },
  { href: '/app/configuracoes', label: 'Ajustes', icon: Settings },
];

export function AppShell({
  context,
  children,
}: {
  context: AppShellContext;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [switching, setSwitching] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const limit = context.subscription?.monthlyLimit ?? 5;
  const pct = Math.min(100, Math.round((context.usageThisMonth / Math.max(1, limit)) * 100));

  async function handleSwitchCompany(companyId: string) {
    if (companyId === context.activeCompany.id) return;
    setSwitching(true);
    notifyNavigationStart('Trocando empresa...');
    try {
      await fetch('/api/companies/switch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ companyId }),
      });
      router.refresh();
    } finally {
      setSwitching(false);
      window.setTimeout(() => notifyNavigationEnd(), 450);
    }
  }

  async function handleLogout() {
    notifyNavigationStart('Saindo...');
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
    router.refresh();
  }

  return (
    <div className="min-h-dvh w-full max-w-full overflow-x-clip flex flex-col lg:flex-row bg-[#f7f6f2]">
      {/* Sidebar Desktop */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-[#ffffff] border-r border-[#e4e1d8] sticky top-0 h-dvh">
        <div className="h-16 px-5 flex items-center border-b border-[#e4e1d8]">
          <BrandLogo href="/app" />
        </div>

        {/* Seletor Multi-Empresa */}
        <div className="p-4 border-b border-[#e4e1d8]">
          <label htmlFor="company-switch-desktop" className="block text-[11px] font-semibold uppercase tracking-wider text-[#6e7582] mb-1.5">
            Empresa ativa
          </label>
          <select
            id="company-switch-desktop"
            value={context.activeCompany.id}
            disabled={switching}
            onChange={(e) => handleSwitchCompany(e.target.value)}
            className="w-full text-sm font-medium bg-[#faf9f5] border border-[#dcd7cb] rounded-lg px-2.5 py-2 text-[#14181f] cursor-pointer"
          >
            {context.companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nomeFantasia || c.razaoSocial} ({formatCnpj(c.cnpj).slice(0, 10)}...)
              </option>
            ))}
          </select>
        </div>

        <nav aria-label="Navegação principal" className="flex-1 p-3 space-y-1 overflow-y-auto">
          {context.isReadOnly ? (
            <>
              <Link
                href="/app"
                aria-current={pathname === '/app' ? 'page' : undefined}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  pathname === '/app'
                    ? 'bg-[#ecf6f2] text-[#0f6e56] font-semibold'
                    : 'text-[#525866] hover:bg-[#f7f6f2] hover:text-[#14181f]'
                }`}
              >
                <Archive className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
                Arquivo Fiscal (XMLs)
              </Link>
              <Link
                href="/planos"
                className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-semibold text-[#0f6e56] bg-[#ecf6f2] border border-[#bdded3] hover:bg-[#d8efe7]"
              >
                <CreditCard className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
                Reativar plano
              </Link>
            </>
          ) : (
            <>
              {NAV_ITEMS.map((item) => {
                const active = item.href === '/app' ? pathname === '/app' : pathname.startsWith(item.href);
                const Icon = item.icon;
                const locked = Boolean(item.osAgenda && !context.hasOsAgenda);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                      active
                        ? 'bg-[#ecf6f2] text-[#0f6e56] font-semibold'
                        : 'text-[#525866] hover:bg-[#f7f6f2] hover:text-[#14181f]'
                    }`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <Icon className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {locked && (
                      <Lock className="w-3.5 h-3.5 text-[#8a909c] shrink-0" aria-label="Requer adicional OS + Agenda" />
                    )}
                  </Link>
                );
              })}
              <Link
                href="/planos"
                className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-[#525866] hover:bg-[#f7f6f2] hover:text-[#14181f]"
              >
                <CreditCard className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
                Planos e pagamento
              </Link>
              <a
                href={IMPULSO_VENDAS_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-[#0f6e56] bg-[#f4fbf8] border border-[#cde5dc] hover:bg-[#ecf6f2] transition-colors"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Rocket className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">Mais vendas (ImpulsoVendas)</span>
                </span>
                <ArrowUpRight className="w-3.5 h-3.5 shrink-0 opacity-80" aria-hidden="true" />
              </a>
            </>
          )}
          {context.user.isSuperAdmin && (
            <Link
              href="/admin"
              className="mt-2 flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-semibold bg-[#f1efe8] text-[#14181f] border border-[#dcd7cb] hover:bg-[#e7e3d9]"
            >
              <LayoutGrid className="w-[18px] h-[18px] shrink-0 text-[#0f6e56]" aria-hidden="true" />
              Painel Admin
            </Link>
          )}
        </nav>

        {/* Medidor de Cota Mensal */}
        <div className="p-4 border-t border-[#e4e1d8] space-y-3">
          <div className="bg-[#faf9f5] border border-[#e4e1d8] rounded-lg p-3">
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-semibold text-[#14181f]">
                {context.isReadOnly ? 'Somente leitura' : context.subscription?.planName ?? 'Teste'}
              </span>
              <span className="font-mono tabular text-[#525866]">
                {context.usageThisMonth}/{limit} notas
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-[#e4e1d8] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  context.isReadOnly || pct >= 90 ? 'bg-[#b42318]' : 'bg-[#0f6e56]'
                }`}
                style={{ width: `${context.isReadOnly ? 100 : pct}%` }}
              />
            </div>
            <div className="mt-2 flex items-center justify-between gap-2">
              <Link
                href="/planos"
                className="text-xs font-semibold text-[#0f6e56] hover:underline"
              >
                {context.isReadOnly ? 'Reativar plano' : 'Alterar plano'}
              </Link>
              <button
                type="button"
                onClick={() => setSupportOpen(true)}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#525866] hover:text-[#0f6e56] cursor-pointer"
              >
                <Headphones className="w-3.5 h-3.5" aria-hidden="true" />
                Suporte
              </button>
            </div>
            <div className="mt-1.5 empty:hidden">
              <PwaInstallButton />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#14181f] truncate">{context.user.name}</p>
              <p className="text-[11px] text-[#6e7582] truncate">{context.user.email}</p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              title="Sair"
              aria-label="Sair da conta"
              className="p-2 rounded-lg text-[#525866] hover:bg-[#f1efe8] hover:text-[#14181f] cursor-pointer"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </aside>

      {/* Área Principal */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Topbar Mobile */}
        <header className="lg:hidden sticky top-0 z-20 bg-[#ffffff] border-b border-[#e4e1d8] px-3 h-14 w-full max-w-full overflow-hidden flex items-center justify-between gap-2">
          <BrandLogo href="/app" compact />
          <div className="flex items-center justify-end gap-1.5 flex-1 min-w-0">
            {context.user.isSuperAdmin && (
              <Link
                href="/admin"
                className="shrink-0 px-2 py-1 rounded-md text-[11px] font-semibold bg-[#ecf6f2] text-[#0f6e56] border border-[#bdded3]"
              >
                Admin
              </Link>
            )}
            <select
              aria-label="Trocar empresa ativa"
              value={context.activeCompany.id}
              onChange={(e) => handleSwitchCompany(e.target.value)}
              className="flex-1 min-w-0 max-w-[116px] truncate text-xs font-medium bg-[#faf9f5] border border-[#dcd7cb] rounded-md px-2 py-1.5 text-[#14181f]"
            >
              {context.companies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nomeFantasia || c.razaoSocial}
                </option>
              ))}
            </select>
            <PwaInstallButton compact />
            <button
              type="button"
              onClick={() => setSupportOpen(true)}
              aria-label="Suporte"
              title="Suporte"
              className="shrink-0 p-1.5 rounded-md text-[#525866] hover:bg-[#f1efe8] hover:text-[#0f6e56]"
            >
              <Headphones className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Sair"
              className="shrink-0 p-1.5 rounded-md text-[#525866] hover:bg-[#f1efe8]"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Aviso de validação de e-mail se ainda não verificado */}
        {!context.user.emailVerifiedAt && (
          <div className="bg-[#fef6e7] border-b border-[#f3d9a8] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-[#7a4700]">
            <span className="inline-flex items-center gap-2">
              <MailWarning className="w-4 h-4 shrink-0" aria-hidden="true" />
              Confirme seu e-mail <strong>{context.user.email}</strong> para garantir recuperação de senha e recebimento de alertas.
            </span>
            <Link href="/verificar-email" className="font-semibold underline whitespace-nowrap">
              Confirmar agora
            </Link>
          </div>
        )}

        {/* Banner de contagem regressiva dos 7 dias grátis / bloqueio / modo arquivo fiscal */}
        {context.activeCompany.blocked ? (
          <div className="bg-[#fef3f2] border-b border-[#f5ccc8] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-[#b42318]">
            <span className="inline-flex items-center gap-2 font-medium">
              <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
              Modo Arquivo Fiscal (somente leitura): esta empresa está suspensa. Consulta e download de XMLs/PDFs antigos continuam liberados, mas emissões e cadastros estão bloqueados.
            </span>
            <Link href="/planos" className="font-semibold underline whitespace-nowrap">
              Reativar plano
            </Link>
          </div>
        ) : context.isSubscriptionExpired ? (
          <div className="bg-[#fef3f2] border-b border-[#f5ccc8] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-[#b42318]">
            <span className="inline-flex items-center gap-2 font-medium">
              <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
              Modo Arquivo Fiscal (somente leitura):{' '}
              {context.subscription?.status === 'trial'
                ? 'seu período de 7 dias grátis terminou.'
                : 'sua assinatura está inativa.'}{' '}
              Consulta e download de XMLs/PDFs antigos continuam liberados, mas emissões e cadastros estão bloqueados.
            </span>
            <Link href="/planos" className="font-semibold underline whitespace-nowrap">
              Reativar plano
            </Link>
          </div>
        ) : context.subscription?.status === 'trial' && context.trialDaysRemaining !== null && context.trialDaysRemaining !== undefined ? (
          <div className="bg-[#ecf6f2] border-b border-[#bdded3] px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-[#0f6e56]">
            <span className="inline-flex items-center gap-2">
              <Clock className="w-4 h-4 shrink-0" aria-hidden="true" />
              Período de teste grátis: restam{' '}
              <strong className="font-mono">{context.trialDaysRemaining}</strong>{' '}
              {context.trialDaysRemaining === 1 ? 'dia' : 'dias'} ({context.usageThisMonth}/{limit} notas usadas).
            </span>
            <Link href="/planos" className="font-semibold underline whitespace-nowrap">
              Escolher plano
            </Link>
          </div>
        ) : null}

        {/* Alerta de vencimento do Certificado Digital A1 */}
        {!context.isReadOnly &&
          context.activeCompany.certDaysRemaining !== null &&
          context.activeCompany.certDaysRemaining !== undefined &&
          context.activeCompany.certDaysRemaining <= 30 && (
            <div
              className={`border-b px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm ${
                context.activeCompany.certDaysRemaining <= 0
                  ? 'bg-[#fef3f2] border-[#f5ccc8] text-[#b42318]'
                  : 'bg-[#fef6e7] border-[#f3d9a8] text-[#7a4700]'
              }`}
            >
              <span className="inline-flex items-center gap-2 font-medium">
                <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
                {context.activeCompany.certDaysRemaining <= 0
                  ? 'Seu Certificado Digital A1 venceu. Envie um novo arquivo .pfx para voltar a emitir.'
                  : `Seu Certificado Digital A1 vence em ${context.activeCompany.certDaysRemaining} ${
                      context.activeCompany.certDaysRemaining === 1 ? 'dia' : 'dias'
                    }. Renove com antecedência para não parar sua emissão.`}
              </span>
              <Link href="/app/configuracoes" className="font-semibold underline whitespace-nowrap">
                Atualizar certificado
              </Link>
            </div>
          )}

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10">
          {children}
          <footer className="mt-12 pt-5 border-t border-[#e4e1d8] space-y-3 text-xs text-[#6e7582]">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
              <span className="font-semibold text-[#14181f] inline-flex items-center gap-1.5">
                <Headphones className="w-3.5 h-3.5 text-[#0f6e56]" aria-hidden="true" />
                Suporte:
              </span>
              <a
                href={SUPPORT_WHATSAPP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[#0f6e56] font-medium hover:underline"
              >
                <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                {SUPPORT_WHATSAPP_DISPLAY}
              </a>
              <a
                href={`mailto:${SUPPORT_EMAIL}`}
                className="inline-flex items-center gap-1 text-[#525866] hover:text-[#14181f] hover:underline"
              >
                <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                {SUPPORT_EMAIL}
              </a>
              <span>{SUPPORT_HOURS_SHORT}</span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#0f6e56]" aria-hidden="true" />
                Dados protegidos (LGPD) • XMLs mantidos por 5 anos
              </span>
              <div className="flex flex-wrap items-center gap-4">
                <FmsBrandBadge variant="compact" />
                <Link href="/privacidade" className="hover:text-[#14181f] underline">
                  Política de Privacidade e LGPD
                </Link>
              </div>
            </div>
          </footer>
        </main>
      </div>

      {/* Bottom Navigation Mobile (uso com uma mão) */}
      <nav
        aria-label="Navegação móvel"
        className={`lg:hidden fixed bottom-0 left-0 right-0 w-full max-w-full z-30 bg-[#ffffff] border-t border-[#e4e1d8] px-1 pt-1 pb-[max(0.5rem,env(safe-area-inset-bottom))] grid ${
          context.isReadOnly ? 'grid-cols-2' : 'grid-cols-5'
        }`}
      >
        {context.isReadOnly ? (
          <>
            <Link
              href="/app"
              aria-current={pathname === '/app' ? 'page' : undefined}
              className={`flex flex-col items-center justify-center py-1.5 rounded-lg text-[11px] font-medium ${
                pathname === '/app' ? 'text-[#0f6e56] font-semibold' : 'text-[#525866]'
              }`}
            >
              <Archive className="w-5 h-5 mb-0.5" aria-hidden="true" />
              Arquivo XMLs
            </Link>
            <Link
              href="/planos"
              className="flex flex-col items-center justify-center py-1.5 rounded-lg text-[11px] font-semibold text-[#0f6e56]"
            >
              <CreditCard className="w-5 h-5 mb-0.5" aria-hidden="true" />
              Reativar plano
            </Link>
          </>
        ) : (
          <>
            {[
              { href: '/app', label: 'Painel', icon: LayoutDashboard },
              { href: '/app/ordens-servico', label: 'OS', icon: ClipboardList },
              { href: '/app/emitir', label: 'Emitir', icon: FilePlus2, primary: true },
              { href: '/app/agenda', label: 'Agenda', icon: CalendarDays },
            ].map((item) => {
              const active = item.href === '/app' ? pathname === '/app' : pathname.startsWith(item.href);
              const Icon = item.icon;
              if (item.primary) {
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="flex flex-col items-center justify-center -mt-4"
                  >
                    <span className="w-12 h-12 rounded-2xl bg-[#0f6e56] text-white flex items-center justify-center shadow-md">
                      <Icon className="w-5 h-5" aria-hidden="true" />
                    </span>
                    <span className="text-[11px] font-semibold text-[#0f6e56] mt-0.5">{item.label}</span>
                  </Link>
                );
              }
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={`flex flex-col items-center justify-center py-1.5 rounded-lg text-[11px] font-medium ${
                    active ? 'text-[#0f6e56] font-semibold' : 'text-[#525866]'
                  }`}
                >
                  <Icon className="w-5 h-5 mb-0.5" aria-hidden="true" />
                  {item.label}
                </Link>
              );
            })}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="flex flex-col items-center justify-center py-1.5 rounded-lg text-[11px] font-medium text-[#525866] cursor-pointer"
            >
              <Menu className="w-5 h-5 mb-0.5" aria-hidden="true" />
              Mais
            </button>
          </>
        )}
      </nav>

      <NativeDialog
        open={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        title="Menu"
        maxWidth="420px"
      >
        <div className="grid grid-cols-2 gap-2.5">
          {[
            { href: '/app/clientes', label: 'Clientes', icon: Users },
            { href: '/app/servicos', label: 'Serviços', icon: BriefcaseBusiness },
            { href: '/app/recorrentes', label: 'Recorrentes', icon: CalendarClock },
            { href: '/app/equipe', label: 'Equipe', icon: UsersRound, osAgenda: true },
            { href: '/app/empresas', label: 'Empresas', icon: Building2 },
            { href: '/app/configuracoes', label: 'Ajustes', icon: Settings },
            { href: '/planos', label: 'Planos', icon: CreditCard },
          ].map((it) => {
            const Icon = it.icon;
            const locked = Boolean(it.osAgenda && !context.hasOsAgenda);
            return (
              <Link
                key={it.href}
                href={it.href}
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center justify-between gap-2 p-3 rounded-lg bg-[#faf9f5] border border-[#e4e1d8] text-sm font-medium text-[#14181f] hover:border-[#0f6e56]"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Icon className="w-4 h-4 text-[#0f6e56] shrink-0" aria-hidden="true" />
                  <span className="truncate">{it.label}</span>
                </span>
                {locked && <Lock className="w-3.5 h-3.5 text-[#8a909c] shrink-0" aria-hidden="true" />}
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              setSupportOpen(true);
            }}
            className="flex items-center gap-2 p-3 rounded-lg bg-[#faf9f5] border border-[#e4e1d8] text-sm font-medium text-[#14181f] hover:border-[#0f6e56] cursor-pointer"
          >
            <Headphones className="w-4 h-4 text-[#0f6e56] shrink-0" aria-hidden="true" />
            Suporte
          </button>
          <a
            href={IMPULSO_VENDAS_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setMobileMenuOpen(false)}
            className="col-span-2 flex items-center justify-between gap-2 p-3 rounded-lg bg-[#f4fbf8] border border-[#bdded3] text-sm font-semibold text-[#0f6e56] hover:bg-[#ecf6f2]"
          >
            <span className="flex items-center gap-2 min-w-0">
              <Rocket className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate">Vender mais com ImpulsoVendas</span>
            </span>
            <ArrowUpRight className="w-4 h-4 shrink-0" aria-hidden="true" />
          </a>
        </div>
      </NativeDialog>

      <NativeDialog
        open={supportOpen}
        onClose={() => setSupportOpen(false)}
        title="Suporte Selo NFS"
        maxWidth="440px"
      >
        <div className="space-y-4">
          <p className="text-sm text-[#525866] leading-relaxed">
            Precisa de ajuda com o cadastro, Certificado Digital A1 ou emissão de NFS-e? Fale com nossa equipe:
          </p>
          <p className="text-xs font-medium text-[#525866] inline-flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-[#0f6e56]" aria-hidden="true" />
            Atendimento: {SUPPORT_HOURS}
          </p>
          <div className="flex flex-col gap-2.5 pt-1">
            <a
              href={SUPPORT_WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-primary w-full text-sm"
            >
              <MessageCircle className="w-4 h-4" aria-hidden="true" />
              WhatsApp {SUPPORT_WHATSAPP_DISPLAY}
            </a>
            <a
              href={`mailto:${SUPPORT_EMAIL}`}
              className="btn-secondary w-full text-sm"
            >
              <Mail className="w-4 h-4 text-[#0f6e56]" aria-hidden="true" />
              {SUPPORT_EMAIL}
            </a>
          </div>
        </div>
      </NativeDialog>

      {context.aiHelpAvailable && <HelpChatWidget />}
    </div>
  );
}
