import Link from 'next/link';
import { asc, eq } from 'drizzle-orm';
import {
  Check,
  ArrowRight,
  Smartphone,
  SearchCheck,
  MessageCircle,
  Mail,
  HardDrive,
  ShieldCheck,
  Building2,
  Repeat2,
  Headphones,
  Clock,
  QrCode,
  CalendarClock,
  TrendingUp,
  ClipboardList,
  CalendarDays,
  UsersRound,
  BellRing,
} from 'lucide-react';
import { getDb } from '@/db';
import { plans } from '@/db/schema';
import { SEED_PLANS } from '@/db/seed';
import { BrandLogo } from '@/components/BrandLogo';
import { CityCompatibilityChecker } from '@/components/CityCompatibilityChecker';
import { PricingPlansSection } from '@/components/PricingPlansSection';
import { FmsBrandBadge, FMS_SITE_URL } from '@/components/FmsBrandBadge';
import { ImpulsoVendasPromo } from '@/components/ImpulsoVendasPromo';
import {
  SUPPORT_WHATSAPP_DISPLAY,
  SUPPORT_WHATSAPP_URL,
  SUPPORT_EMAIL,
  SUPPORT_HOURS,
  SUPPORT_HOURS_SHORT,
} from '@/lib/support';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  let planRows: Array<{
    id: string;
    name: string;
    tagline: string;
    priceCents: number;
    osAgendaAddonCents: number;
    monthlyLimit: number;
    featuresJson: string;
    recommended: boolean;
  }> = SEED_PLANS.filter((p) => p.active);

  try {
    const db = await getDb();
    const rows = await db
      .select()
      .from(plans)
      .where(eq(plans.active, true))
      .orderBy(asc(plans.sortOrder));
    if (rows.length > 0) {
      planRows = rows;
    }
  } catch (err) {
    console.error('Aviso: usando SEED_PLANS na home devido a erro no DB:', err);
  }

  return (
    <div className="min-h-dvh bg-[#f7f6f2] text-[#14181f]">
      {/* Cabeçalho */}
      <header className="sticky top-0 z-20 bg-[#f7f6f2]/92 backdrop-blur border-b border-[#e4e1d8]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <BrandLogo />
          <nav aria-label="Menu principal" className="hidden md:flex items-center gap-7 text-sm font-medium text-[#525866]">
            <a href="#como-funciona" className="hover:text-[#14181f]">Como funciona</a>
            <a href="#facilitadores" className="hover:text-[#14181f]">Facilitadores</a>
            <a href="#verificar-cidade" className="hover:text-[#14181f]">Cidades atendidas</a>
            <a href="#planos" className="hover:text-[#14181f]">Planos</a>
            <Link href="/contador/entrar" className="hover:text-[#0f6e56] font-semibold">Sou Contador</Link>
            <Link href="/equipe/entrar" className="hover:text-[#0f6e56]">Sou Funcionário</Link>
            <a href="#suporte" className="hover:text-[#14181f]">Suporte</a>
            <Link href="/privacidade" className="hover:text-[#14181f]">LGPD</Link>
          </nav>
          <div className="flex items-center gap-2.5">
            <Link href="/login" className="text-sm font-semibold text-[#14181f] px-3 py-2 rounded-lg hover:bg-[#ebe8df]">
              Entrar
            </Link>
            <Link href="/cadastro" className="btn-primary text-sm min-h-[40px] px-4">
              Testar grátis
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-12 pb-16 lg:pt-20 lg:pb-24">
          <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-7">
              <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#0f6e56] bg-[#ecf6f2] border border-[#bdded3] px-3 py-1 rounded-full mb-5">
                NFS-e + Ordens de Serviço &amp; Agenda no celular e computador
              </p>
              <h1 className="text-3xl sm:text-5xl font-bold tracking-[-0.03em] leading-[1.1] text-[#14181f] mb-5">
                Emita nota fiscal de serviço em menos de 30 segundos.
              </h1>
              <p className="text-base sm:text-lg text-[#525866] leading-relaxed max-w-xl mb-8">
                Feito para prestadores de serviço, consultórios e pequenas empresas que não querem um ERP pesado. Emita notas direto pelo celular e, se precisar, <strong>ative também Ordens de Serviço e Agenda da Equipe integradas</strong> — com lembretes automáticos e NFS-e já preenchida ao concluir o atendimento.
              </p>
              <div className="flex flex-col sm:flex-row gap-3 mb-6">
                <Link href="/cadastro?plano=trial" className="btn-primary text-base min-h-[50px] px-6">
                  Testar 7 dias grátis
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
                <a href="#planos" className="btn-secondary text-base min-h-[50px] px-6">
                  Ver planos a partir de R$ 29,90
                </a>
              </div>
              <p className="text-xs text-[#6e7582]">
                7 dias grátis sem cartão (inclui NFS-e + OS e Agenda para testar) • Cancele quando quiser • XMLs no Google Drive por 5 anos • Desenvolvido pela{' '}
                <a
                  href={FMS_SITE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[#525866] hover:text-[#0f6e56] underline underline-offset-2"
                >
                  FMS Sistemas
                </a>
              </p>
            </div>

            {/* Prévia realista do cartão de emissão (editorial, sem brilho artificial) */}
            <div className="lg:col-span-5">
              <div className="card shadow-[0_14px_40px_rgba(20,24,31,0.06)] overflow-hidden">
                <div className="px-5 py-3.5 bg-[#faf9f5] border-b border-[#e4e1d8] flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#525866]">Nova NFS-e expressa</span>
                  <span className="font-mono text-xs text-[#0f6e56] font-semibold">Nº 000148</span>
                </div>
                <div className="p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#ecf6f2] border border-[#bdded3] text-[11px] font-semibold text-[#0f6e56]">
                    <span>OS #0042 concluída • Preenchido pela Agenda</span>
                    <span className="font-mono uppercase text-[10px] px-1.5 py-0.5 rounded bg-white border border-[#bdded3]">Opcional</span>
                  </div>
                  <div className="p-3 rounded-lg bg-[#faf9f5] border border-[#e4e1d8]">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6e7582] mb-1">
                      Cliente (preenchido pelo CNPJ)
                    </p>
                    <p className="text-sm font-semibold text-[#14181f]">Clínica Horizonte Saúde Ltda</p>
                    <p className="text-xs font-mono text-[#525866] tabular mt-0.5">
                      24.518.902/0001-44 • São Paulo / SP
                    </p>
                  </div>
                  <div className="p-3 rounded-lg bg-[#faf9f5] border border-[#e4e1d8]">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6e7582] mb-1">
                      Serviço favorito (LC 116 pronta)
                    </p>
                    <p className="text-sm font-medium text-[#14181f]">
                      Suporte técnico mensal em informática
                    </p>
                    <p className="text-xs font-mono text-[#525866] mt-0.5">
                      LC 116: 01.07 • ISS 2,00%
                    </p>
                  </div>
                  <div className="flex items-end justify-between pt-1">
                    <div>
                      <p className="text-xs text-[#6e7582]">Valor do serviço</p>
                      <p className="text-2xl font-bold font-mono tabular text-[#14181f]">R$ 1.850,00</p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-[#6e7582]">ISS estimado</p>
                      <p className="text-sm font-semibold font-mono tabular text-[#525866]">R$ 37,00</p>
                    </div>
                  </div>
                  <div className="pt-2 border-t border-[#eeebe3] flex items-center justify-between text-xs text-[#0f6e56] font-medium">
                    <span className="inline-flex items-center gap-1.5">
                      <MessageCircle className="w-4 h-4" aria-hidden="true" />
                      Link no WhatsApp
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Mail className="w-4 h-4" aria-hidden="true" />
                      PDF + XML por e-mail
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Como funciona em 3 passos */}
        <section id="como-funciona" className="border-y border-[#e4e1d8] bg-[#ffffff] py-16">
          <div className="max-w-6xl mx-auto px-4 sm:px-6">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight mb-2">
              Do cadastro à primeira nota sem burocracia
            </h2>
            <p className="text-[#525866] mb-10 max-w-2xl">
              Pensado para o cliente entrar, cadastrar sua empresa em minutos, ativar o plano no Mercado Pago e já sair emitindo.
            </p>
            <div className="grid md:grid-cols-3 gap-6">
              {[
                {
                  step: '01',
                  title: 'Digite seu CNPJ',
                  desc: 'Razão social, nome fantasia, CNAE e endereço completo vêm preenchidos automaticamente. Você só confirma o e-mail e aceita os termos LGPD.',
                },
                {
                  step: '02',
                  title: 'Escolha um serviço pronto',
                  desc: 'Nossa carga inicial já traz códigos LC 116, NBS e alíquotas de ISS sugeridas para saúde, TI, consultoria, estética, engenharia e mais.',
                },
                {
                  step: '03',
                  title: 'Emita e envie em 1 toque',
                  desc: 'A nota sai com link público para impressão em PDF, XML arquivado no Google Drive e botão pronto para enviar no WhatsApp e e-mail do cliente.',
                },
              ].map((item) => (
                <div key={item.step} className="p-6 rounded-xl bg-[#faf9f5] border border-[#e4e1d8]">
                  <span className="font-mono text-xs font-semibold text-[#0f6e56] block mb-3">
                    PASSO {item.step}
                  </span>
                  <h3 className="text-lg font-bold mb-2">{item.title}</h3>
                  <p className="text-sm text-[#525866] leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Facilitadores */}
        <section id="facilitadores" className="max-w-6xl mx-auto px-4 sm:px-6 py-16">
          <div className="max-w-2xl mb-10">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight mb-2">
              Facilitadores feitos para o dia a dia real
            </h2>
            <p className="text-[#525866]">
              Cada recurso foi desenhado para economizar digitação, evitar erro fiscal e facilitar o fechamento com o contador.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {[
              {
                icon: QrCode,
                title: 'Cobrança Pix junto da NFS-e',
                desc: 'A nota já sai com QR Code e Pix Copia e Cola no valor líquido exato. O dinheiro cai direto na sua conta, sem taxa.',
              },
              {
                icon: CalendarClock,
                title: 'Notas recorrentes em 1 clique',
                desc: 'Cadastre contratos fixos mensais, receba lembrete por e-mail e emita todas as notas do mês de uma só vez.',
              },
              {
                icon: Smartphone,
                title: 'App instalável no celular (PWA)',
                desc: 'Instale na tela inicial do Android ou iPhone sem loja de aplicativos. Emita de qualquer lugar em segundos.',
              },
              {
                icon: TrendingUp,
                title: 'Termômetro anual MEI / Simples',
                desc: 'Acompanhe no painel seu acumulado do ano e receba alerta visual ao se aproximar do teto ou faixa tributária.',
              },
              {
                icon: HardDrive,
                title: 'Google Drive + Portal do Contador',
                desc: 'XMLs organizados por CNPJ e mês, envio automático todo dia 1º e link exclusivo somente leitura para a contabilidade.',
              },
              {
                icon: ShieldCheck,
                title: 'Certificado A1 monitorado e LGPD',
                desc: 'Alertas automáticos antes de o Certificado A1 vencer, criptografia AES-256 e autopreenchimento por CNPJ/CEP.',
              },
              {
                icon: ClipboardList,
                title: 'Ordens de Serviço',
                optional: true,
                desc: 'Crie OS pelo celular com cliente, serviço, valor e impostos prontos. Ao concluir, emita a NFS-e em 1 clique.',
              },
              {
                icon: CalendarDays,
                title: 'Agenda da equipe + Lembretes',
                optional: true,
                desc: 'Agenda por funcionário (ou sozinho) com visão por período, lembrete automático X dias antes e resumo diário.',
              },
              {
                icon: UsersRound,
                title: 'Painel exclusivo do funcionário',
                optional: true,
                desc: 'Cada profissional acessa somente a própria agenda pelo celular para acompanhar e concluir atendimentos.',
              },
            ].map((feat: { icon: typeof QrCode; title: string; desc: string; optional?: boolean }) => {
              const Icon = feat.icon;
              return (
                <div
                  key={feat.title}
                  className={`card p-5 ${feat.optional ? 'border-[#bdded3] bg-[#fafdfb]' : ''}`}
                >
                  <div className="flex items-start justify-between gap-2 mb-4">
                    <div className="w-10 h-10 rounded-lg bg-[#ecf6f2] text-[#0f6e56] flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5" aria-hidden="true" />
                    </div>
                    {feat.optional && (
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#ecf6f2] text-[#0f6e56] border border-[#bdded3] whitespace-nowrap">
                        Opcional • +OS e Agenda
                      </span>
                    )}
                  </div>
                  <h3 className="font-bold text-base mb-1.5">{feat.title}</h3>
                  <p className="text-sm text-[#525866] leading-relaxed">{feat.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Destaque Módulo OS + Agenda */}
        <section className="border-t border-[#e4e1d8] bg-[#ffffff] py-14">
          <div className="max-w-6xl mx-auto px-4 sm:px-6">
            <div className="grid lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-7 space-y-3">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-[#ecf6f2] text-[#0f6e56] border border-[#bdded3]">
                  <BellRing className="w-3.5 h-3.5" aria-hidden="true" />
                  Novo módulo opcional integrado
                </span>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#14181f]">
                  Ordens de Serviço + Agenda da Equipe ligadas direto à NFS-e
                </h2>
                <p className="text-sm sm:text-base text-[#525866] leading-relaxed">
                  Precisa organizar atendimentos antes de emitir a nota? Adicione ao seu plano a partir de <strong>+R$ 20,00/mês</strong> (Start com OS e Agenda por <strong>R$ 49,90</strong>). O cliente recebe lembrete automático, seu funcionário vê só a própria agenda e, ao concluir o serviço, você emite a nota fiscal já preenchida.
                </p>
                <div className="flex flex-wrap gap-3 pt-1">
                  <Link href="/cadastro?plano=trial" className="btn-primary text-sm min-h-[44px]">
                    Testar tudo por 7 dias grátis
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </Link>
                  <Link href="/equipe/entrar" className="btn-secondary text-sm min-h-[44px]">
                    Acesso de Funcionário
                  </Link>
                </div>
              </div>
              <div className="lg:col-span-5 grid grid-cols-2 gap-3 text-xs">
                {[
                  { title: 'OS mobile', sub: 'Status em 1 toque e dados fiscais prontos' },
                  { title: 'Visão por período', sub: 'Dia, semana ou De/Até de toda a equipe' },
                  { title: 'Lembrete X dias antes', sub: 'E-mail automático + WhatsApp pronto' },
                  { title: 'Resumo diário', sub: '1x por dia para o dono e cada funcionário' },
                ].map((c) => (
                  <div key={c.title} className="p-4 rounded-xl bg-[#faf9f5] border border-[#e4e1d8]">
                    <p className="font-bold text-[#14181f] text-sm">{c.title}</p>
                    <p className="text-[#525866] mt-1 leading-relaxed">{c.sub}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Verificador de compatibilidade municipal */}
        <section id="verificar-cidade" className="border-t border-[#e4e1d8] bg-[#f7f6f2] py-14">
          <div className="max-w-6xl mx-auto px-4 sm:px-6">
            <div className="card p-6 sm:p-8 space-y-4">
              <div className="max-w-2xl space-y-1.5">
                <p className="text-xs font-bold uppercase tracking-wider text-[#0f6e56]">
                  Antes de assinar
                </p>
                <h2 className="text-2xl font-bold tracking-tight text-[#14181f]">
                  Verifique se sua cidade já emite pelo Portal Nacional
                </h2>
                <p className="text-sm text-[#525866] leading-relaxed">
                  O Selo NFS emite diretamente pelo <strong>Padrão Nacional da NFS-e</strong> (sem taxas extras por nota). Consulte agora pelo CEP ou CNPJ da sua empresa — direto na base oficial do governo.
                </p>
              </div>
              <CityCompatibilityChecker showCta />
            </div>
          </div>
        </section>

        {/* Seção Portal do Contador */}
        <section id="contadores" className="border-t border-[#e4e1d8] bg-[#ecf6f2] py-14">
          <div className="max-w-6xl mx-auto px-4 sm:px-6">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="max-w-2xl space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-[#0f6e56]">
                  Gratuito para escritórios de contabilidade
                </p>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#14181f]">
                  Portal do Contador: todos os seus clientes em um só painel
                </h2>
                <p className="text-sm sm:text-base text-[#374151] leading-relaxed">
                  Chega de cobrar XML por WhatsApp todo início de mês. Cadastre seu escritório gratuitamente, acompanhe o faturamento, alertas de Certificado A1 e teto MEI/Simples, visualize DANFSEs e baixe o ZIP consolidado de toda a carteira.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-3 shrink-0">
                <Link href="/contador/cadastro" className="btn-primary text-sm px-5 min-h-[46px]">
                  Criar Portal grátis
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
                <Link href="/contador/entrar" className="btn-secondary text-sm px-5 min-h-[46px] bg-white">
                  Acessar Portal
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Planos */}
        <section id="planos" className="border-t border-[#e4e1d8] bg-[#ffffff] py-16">
          <div className="max-w-6xl mx-auto px-4 sm:px-6">
            <div className="max-w-2xl mb-8">
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight mb-2">
                Planos simples por volume de notas
              </h2>
              <p className="text-[#525866]">
                Pagamento mensal via Mercado Pago, sem fidelidade. Comece pequeno e mude de plano quando sua empresa crescer.
              </p>
            </div>

            <div className="mb-6 p-5 rounded-xl bg-[#ecf6f2] border border-[#bdded3] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#0f6e56]">
                  Teste sem compromisso
                </p>
                <h3 className="text-lg font-bold text-[#14181f] mt-0.5">
                  7 dias grátis para testar tudo no celular
                </h3>
                <p className="text-sm text-[#374151] mt-1">
                  Cadastre sua empresa, emita até 5 notas fiscais, teste o envio no WhatsApp e e-mail. Não pedimos cartão de crédito.
                </p>
              </div>
              <Link href="/cadastro?plano=trial" className="btn-primary shrink-0 text-sm">
                Ativar 7 dias grátis
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            </div>
            <PricingPlansSection plans={planRows} />
          </div>
        </section>
        {/* ImpulsoVendas — Cross-sell FMS Sistemas */}
        <ImpulsoVendasPromo variant="section" />

        {/* Suporte */}
        <section id="suporte" className="border-t border-[#e4e1d8] bg-[#f7f6f2] py-14">
          <div className="max-w-6xl mx-auto px-4 sm:px-6">
            <div className="card p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="space-y-2 max-w-xl">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#0f6e56]">
                  <Headphones className="w-4 h-4" aria-hidden="true" />
                  Suporte Selo NFS
                </span>
                <h2 className="text-2xl font-bold tracking-tight text-[#14181f]">
                  Suporte humano para ajudar na sua emissão
                </h2>
                <p className="text-sm text-[#525866] leading-relaxed">
                  Precisa de ajuda com o cadastro, certificado digital A1 ou primeira nota fiscal? Fale direto com nossa equipe.
                </p>
                <p className="text-xs font-medium text-[#525866] inline-flex items-center gap-1.5 pt-1">
                  <Clock className="w-3.5 h-3.5 text-[#0f6e56]" aria-hidden="true" />
                  Atendimento: {SUPPORT_HOURS}
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-3 shrink-0">
                <a
                  href={SUPPORT_WHATSAPP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-primary text-sm"
                >
                  <MessageCircle className="w-4 h-4" aria-hidden="true" />
                  WhatsApp {SUPPORT_WHATSAPP_DISPLAY}
                </a>
                <a
                  href={`mailto:${SUPPORT_EMAIL}`}
                  className="btn-secondary text-sm"
                >
                  <Mail className="w-4 h-4 text-[#0f6e56]" aria-hidden="true" />
                  {SUPPORT_EMAIL}
                </a>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#e4e1d8] bg-[#f7f6f2] py-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col gap-6 text-sm text-[#525866]">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <BrandLogo />
              <p className="text-xs text-[#6e7582] inline-flex items-center gap-1.5 ml-1">
                <ShieldCheck className="w-3.5 h-3.5 text-[#0f6e56]" aria-hidden="true" />
                Conformidade LGPD (Lei 13.709/2018) e guarda fiscal segura.
              </p>
              <p className="text-xs text-[#6e7582] ml-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                <a
                  href={SUPPORT_WHATSAPP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[#0f6e56] font-medium"
                >
                  WhatsApp: {SUPPORT_WHATSAPP_DISPLAY}
                </a>
                <span aria-hidden="true">•</span>
                <a href={`mailto:${SUPPORT_EMAIL}`} className="hover:text-[#0f6e56] font-medium">
                  {SUPPORT_EMAIL}
                </a>
                <span aria-hidden="true">•</span>
                <span>{SUPPORT_HOURS_SHORT}</span>
              </p>
            </div>
            <FmsBrandBadge variant="footer" />
          </div>
          <div className="pt-4 border-t border-[#e4e1d8] flex flex-wrap items-center justify-between gap-4 text-xs font-medium">
            <span className="text-[#6e7582] font-normal">
              © {new Date().getFullYear()} Selo NFS • FMS Sistemas
            </span>
            <div className="flex flex-wrap gap-5">
              <Link href="/privacidade" className="hover:text-[#14181f]">Política de Privacidade e LGPD</Link>
              <Link href="/equipe/entrar" className="hover:text-[#14181f]">Painel do Funcionário</Link>
              <Link href="/planos" className="hover:text-[#14181f]">Planos</Link>
              <Link href="/login" className="hover:text-[#14181f]">Entrar</Link>
              <Link href="/cadastro" className="hover:text-[#14181f]">Criar conta</Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
