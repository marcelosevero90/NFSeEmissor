'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Check, CalendarDays } from 'lucide-react';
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

export function PricingPlansSection({ plans }: { plans: LandingPlan[] }) {
  const [withOsAgenda, setWithOsAgenda] = useState(true);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-[#faf9f5] border border-[#e4e1d8]">
        <div className="flex items-start gap-3">
          <span className="w-9 h-9 rounded-lg bg-[#ecf6f2] text-[#0f6e56] flex items-center justify-center shrink-0">
            <CalendarDays className="w-4 h-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-bold text-[#14181f]">
              Adicional opcional: Ordens de Serviço + Agenda da Equipe
            </p>
            <p className="text-xs text-[#525866]">
              Inclui OS mobile, agenda por profissional, painel exclusivo do funcionário, lembretes e resumo diário.
            </p>
          </div>
        </div>
        <div role="tablist" aria-label="Modalidade do plano" className="inline-flex rounded-lg bg-[#eae7de] p-1 gap-1 shrink-0 self-start sm:self-auto">
          <button
            type="button"
            role="tab"
            aria-selected={!withOsAgenda}
            onClick={() => setWithOsAgenda(false)}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
              !withOsAgenda ? 'bg-white text-[#14181f] shadow-xs' : 'text-[#525866]'
            }`}
          >
            Somente NFS-e
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={withOsAgenda}
            onClick={() => setWithOsAgenda(true)}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
              withOsAgenda ? 'bg-[#0f6e56] text-white shadow-xs' : 'text-[#525866]'
            }`}
          >
            + OS e Agenda
          </button>
        </div>
      </div>

      <div className="grid md:grid-cols-3 gap-5">
        {plans.map((plan) => {
          const features = JSON.parse(plan.featuresJson) as string[];
          const addon = withOsAgenda ? plan.osAgendaAddonCents ?? 0 : 0;
          const totalCents = plan.priceCents + addon;
          return (
            <div
              key={plan.id}
              className={`rounded-xl p-6 flex flex-col border ${
                plan.recommended
                  ? 'border-[#0f6e56] bg-[#fafdfb] ring-1 ring-[#0f6e56]'
                  : 'border-[#e4e1d8] bg-[#ffffff]'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-lg font-bold">{plan.name}</h3>
                {plan.recommended && (
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#ecf6f2] text-[#0f6e56]">
                    Mais usado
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
                    Base {formatBRL(plan.priceCents / 100)} + {formatBRL(addon / 100)} módulo OS/Agenda
                  </p>
                )}
              </div>
              <ul className="space-y-2.5 text-sm text-[#374151] flex-1 mb-6">
                {withOsAgenda && (
                  <li className="flex items-start gap-2 font-semibold text-[#0f6e56]">
                    <Check className="w-4 h-4 text-[#0f6e56] shrink-0 mt-0.5" aria-hidden="true" />
                    <span>Ordens de Serviço + Agenda da Equipe + Lembretes + Portal do Funcionário</span>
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
                className={plan.recommended ? 'btn-primary w-full text-sm' : 'btn-secondary w-full text-sm'}
              >
                Começar com {plan.name}{withOsAgenda ? ' + Agenda' : ''}
              </Link>
            </div>
          );
        })}
      </div>
    </div>
  );
}
