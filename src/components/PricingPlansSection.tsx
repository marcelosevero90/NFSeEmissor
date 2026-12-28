import Link from 'next/link';
import { Check, CalendarDays, FileText } from 'lucide-react';
import { formatBRL } from '@/lib/validators';

export interface LandingPlan {
  id: string;
  name: string;
  tagline: string;
  priceCents: number;
  osAgendaAddonCents: number;
  monthlyLimit: number;
  featuresJson: string;
  recommended: boolean;
}

const OS_AGENDA_HIGHLIGHTS = [
  'Ordens de Serviço (OS) mobile com dados fiscais prontos',
  'Agenda por funcionário (ou sozinho) com visão por período',
  'Painel exclusivo do funcionário (ativar/desativar)',
  'Lembretes X dias antes (e-mail auto + WhatsApp pronto)',
  'Resumo diário da agenda para dono e equipe + NFS-e em 1 clique',
];

function PlanCard({
  plan,
  withOsAgenda,
}: {
  plan: LandingPlan;
  withOsAgenda: boolean;
}) {
  const features = JSON.parse(plan.featuresJson) as string[];
  const addon = withOsAgenda ? plan.osAgendaAddonCents ?? 0 : 0;
  const totalCents = plan.priceCents + addon;
  const isHighlighted = plan.recommended;

  return (
    <div
      className={`rounded-xl p-6 flex flex-col border ${
        withOsAgenda
          ? isHighlighted
            ? 'border-[#0f6e56] bg-[#f4fbf8] ring-2 ring-[#0f6e56]'
            : 'border-[#bdded3] bg-[#fafdfb]'
          : isHighlighted
          ? 'border-[#0f6e56] bg-[#fafdfb] ring-1 ring-[#0f6e56]'
          : 'border-[#e4e1d8] bg-[#ffffff]'
      }`}
    >
      <div className="flex items-start justify-between gap-2 mb-2">
        <h4 className="text-lg font-bold text-[#14181f]">
          {plan.name}
          {withOsAgenda ? ' + OS e Agenda' : ''}
        </h4>
        {isHighlighted && (
          <span
            className={`text-[11px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap shrink-0 ${
              withOsAgenda
                ? 'bg-[#0f6e56] text-white'
                : 'bg-[#ecf6f2] text-[#0f6e56]'
            }`}
          >
            {withOsAgenda ? 'Mais completo' : 'Mais usado'}
          </span>
        )}
      </div>
      <p className="text-xs text-[#525866] min-h-[36px] mb-4">{plan.tagline}</p>
      <div className="mb-5">
        <span className="text-3xl font-bold font-mono tabular text-[#14181f]">
          {formatBRL(totalCents / 100)}
        </span>
        <span className="text-xs text-[#6e7582]"> / mês</span>
        <p className="text-xs font-semibold text-[#0f6e56] mt-1 font-mono tabular">
          Até {plan.monthlyLimit} NFS-e/mês{withOsAgenda ? ' + OS e Agenda' : ''}
        </p>
        {withOsAgenda && addon > 0 && (
          <p className="text-[11px] text-[#6e7582] mt-0.5">
            Base {formatBRL(plan.priceCents / 100)} + {formatBRL(addon / 100)} módulo opcional
          </p>
        )}
      </div>

      <ul className="space-y-2 text-sm text-[#374151] flex-1 mb-6">
        {withOsAgenda && (
          <li className="p-2.5 rounded-lg bg-[#ecf6f2] border border-[#cde0d8] space-y-1.5 mb-2">
            <span className="block text-[11px] font-bold uppercase tracking-wider text-[#0f6e56]">
              Inclui módulo opcional:
            </span>
            {OS_AGENDA_HIGHLIGHTS.map((item) => (
              <span key={item} className="flex items-start gap-2 text-xs text-[#1f3b32] font-medium">
                <Check className="w-3.5 h-3.5 text-[#0f6e56] shrink-0 mt-0.5" aria-hidden="true" />
                <span>{item}</span>
              </span>
            ))}
          </li>
        )}
        {features.map((f) => (
          <li key={f} className="flex items-start gap-2">
            <Check className="w-4 h-4 text-[#0f6e56] shrink-0 mt-0.5" aria-hidden="true" />
            <span>{f}</span>
          </li>
        ))}
      </ul>

      <Link
        href={`/cadastro?plano=${plan.id}${withOsAgenda ? '&modulo=os_agenda' : ''}`}
        className={isHighlighted ? 'btn-primary w-full text-sm' : 'btn-secondary w-full text-sm'}
      >
        Começar com {plan.name}
        {withOsAgenda ? ' + Agenda' : ''}
      </Link>
    </div>
  );
}

export function PricingPlansSection({ plans }: { plans: LandingPlan[] }) {
  return (
    <div className="space-y-10">
      {/* Bloco 1: Somente Emissor de NFS-e */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#e4e1d8]">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-[#f1efe8] text-[#14181f] flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <h3 className="text-lg font-bold text-[#14181f]">
                Somente Emissor de NFS-e
              </h3>
              <p className="text-xs text-[#525866]">
                Ideal se você já controla sua agenda em outro lugar e quer só emitir notas rápido.
              </p>
            </div>
          </div>
          <span className="text-xs font-semibold text-[#525866] bg-[#f1efe8] border border-[#dcd7cb] px-2.5 py-1 rounded-full">
            3 planos essenciais
          </span>
        </div>

        <div className="grid md:grid-cols-3 gap-5">
          {plans.map((plan) => (
            <PlanCard key={`base-${plan.id}`} plan={plan} withOsAgenda={false} />
          ))}
        </div>
      </div>

      {/* Bloco 2: Emissor de NFS-e + Ordens de Serviço e Agenda */}
      <div id="planos-os-agenda" className="space-y-4 scroll-mt-20">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b-2 border-[#0f6e56]">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-[#0f6e56] text-white flex items-center justify-center shrink-0">
              <CalendarDays className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-lg font-bold text-[#14181f]">
                  NFS-e + Ordens de Serviço e Agenda
                </h3>
                <span className="text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#ecf6f2] text-[#0f6e56] border border-[#bdded3]">
                  Módulo integrado opcional
                </span>
              </div>
              <p className="text-xs text-[#525866]">
                Tudo do emissor + controle completo de atendimentos, equipe, lembretes automáticos e NFS-e em 1 clique ao concluir.
              </p>
            </div>
          </div>
          <span className="text-xs font-bold text-[#0f6e56] bg-[#ecf6f2] border border-[#bdded3] px-2.5 py-1 rounded-full">
            A partir de R$ 49,90/mês
          </span>
        </div>

        <div className="grid md:grid-cols-3 gap-5">
          {plans.map((plan) => (
            <PlanCard key={`os-${plan.id}`} plan={plan} withOsAgenda />
          ))}
        </div>
      </div>
    </div>
  );
}
