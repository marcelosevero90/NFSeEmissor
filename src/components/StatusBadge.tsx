import { CheckCircle2, XCircle, Clock, AlertTriangle } from 'lucide-react';

type BadgeVariant =
  | 'autorizada'
  | 'cancelada'
  | 'active'
  | 'trial'
  | 'pending'
  | 'past_due'
  | 'cancelled'
  | 'homologacao'
  | 'producao';

const CONFIG: Record<BadgeVariant, { label: string; className: string; icon: typeof CheckCircle2 }> = {
  autorizada: {
    label: 'Autorizada',
    className: 'bg-[#ecf6f2] text-[#0f6e56] border-[#bdded3]',
    icon: CheckCircle2,
  },
  cancelada: {
    label: 'Cancelada',
    className: 'bg-[#fef3f2] text-[#b42318] border-[#f5ccc8]',
    icon: XCircle,
  },
  active: {
    label: 'Ativo',
    className: 'bg-[#ecf6f2] text-[#0f6e56] border-[#bdded3]',
    icon: CheckCircle2,
  },
  trial: {
    label: 'Teste grátis',
    className: 'bg-[#fef6e7] text-[#9a5b00] border-[#f3d9a8]',
    icon: Clock,
  },
  pending: {
    label: 'Aguardando pagamento',
    className: 'bg-[#fef6e7] text-[#9a5b00] border-[#f3d9a8]',
    icon: Clock,
  },
  past_due: {
    label: 'Em atraso',
    className: 'bg-[#fef3f2] text-[#b42318] border-[#f5ccc8]',
    icon: AlertTriangle,
  },
  cancelled: {
    label: 'Cancelada',
    className: 'bg-[#f1efe8] text-[#525866] border-[#dcd7cb]',
    icon: XCircle,
  },
  homologacao: {
    label: 'Homologação',
    className: 'bg-[#fef6e7] text-[#9a5b00] border-[#f3d9a8]',
    icon: Clock,
  },
  producao: {
    label: 'Produção',
    className: 'bg-[#ecf6f2] text-[#0f6e56] border-[#bdded3]',
    icon: CheckCircle2,
  },
};

export function StatusBadge({ status }: { status: string }) {
  const cfg = CONFIG[status as BadgeVariant] ?? {
    label: status,
    className: 'bg-[#f1efe8] text-[#525866] border-[#dcd7cb]',
    icon: Clock,
  };
  const Icon = cfg.icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border whitespace-nowrap ${cfg.className}`}
    >
      <Icon className="w-3.5 h-3.5" aria-hidden="true" />
      {cfg.label}
    </span>
  );
}
