import Link from 'next/link';
import { CalendarCheck2, ClipboardList, UsersRound, ArrowRight, BellRing, FileCheck2 } from 'lucide-react';

export function OsAgendaUpgradeGate({ title }: { title: string }) {
  return (
    <div className="max-w-3xl mx-auto py-8">
      <div className="card p-6 sm:p-8 space-y-6">
        <div className="space-y-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-[#ecf6f2] text-[#0f6e56] border border-[#bdded3]">
            Módulo adicional opcional
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#14181f]">
            {title}
          </h1>
          <p className="text-sm sm:text-base text-[#525866] leading-relaxed">
            Gerencie ordens de serviço, agenda por funcionário (ou sozinho), painel exclusivo para a equipe, lembretes automáticos e resumo diário — e converta o serviço concluído em NFS-e em um clique.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 gap-3.5">
          {[
            {
              icon: ClipboardList,
              label: 'Ordens de Serviço (OS)',
              desc: 'Status fácil no celular, técnico responsável, prioridade e dados fiscais prontos.',
            },
            {
              icon: CalendarCheck2,
              label: 'Agenda por profissional',
              desc: 'Visão por dia, semana e período para toda a equipe ou somente para você.',
            },
            {
              icon: UsersRound,
              label: 'Painel exclusivo da equipe',
              desc: 'Cada funcionário vê apenas a própria agenda, com botão de ativar/desativar.',
            },
            {
              icon: BellRing,
              label: 'Lembretes e resumo diário',
              desc: 'Avise clientes X dias antes por e-mail/WhatsApp e receba a agenda do dia.',
            },
            {
              icon: FileCheck2,
              label: '1 clique para emitir NFS-e',
              desc: 'Ao concluir a OS ou agendamento, todos os campos fiscais já abrem preenchidos.',
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.label} className="p-3.5 rounded-lg bg-[#faf9f5] border border-[#e4e1d8] flex gap-3">
                <span className="w-9 h-9 rounded-lg bg-[#ecf6f2] text-[#0f6e56] flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-[#14181f]">{item.label}</p>
                  <p className="text-xs text-[#525866] mt-0.5 leading-relaxed">{item.desc}</p>
                </div>
              </div>
            );
          })}
        </div>

        <div className="p-4 rounded-xl bg-[#ecf6f2] border border-[#bdded3] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#0f6e56]">
              Adicional a partir de +R$ 20,00/mês
            </p>
            <p className="text-sm text-[#374151] mt-0.5">
              Start com OS + Agenda por <strong>R$ 49,90</strong> • Pro por <strong>R$ 89,90</strong> • Business por <strong>R$ 159,90</strong>
            </p>
          </div>
          <Link href="/planos?modulo=os_agenda" className="btn-primary text-sm shrink-0">
            Ativar no meu plano
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </div>
  );
}
