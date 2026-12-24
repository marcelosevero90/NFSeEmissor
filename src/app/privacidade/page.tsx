import Link from 'next/link';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';

export default function PrivacidadePage() {
  return (
    <div className="min-h-dvh bg-[#f7f6f2] text-[#14181f]">
      <header className="bg-[#ffffff] border-b border-[#e4e1d8]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <BrandLogo />
          <Link href="/" className="text-sm font-medium text-[#525866] hover:text-[#14181f] inline-flex items-center gap-1.5">
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Voltar
          </Link>
        </div>
      </header>
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-10">
        <div className="card p-6 sm:p-10 space-y-6">
          <div className="flex items-center gap-2 text-[#0f6e56] text-xs font-semibold uppercase tracking-wider">
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            Lei nº 13.709/2018 (LGPD) • Versão 2026.1
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
            Política de Privacidade, Proteção de Dados e Guarda Fiscal
          </h1>
          <p className="text-sm text-[#525866] leading-relaxed">
            O NotaClara foi projetado seguindo os princípios de minimização, segurança e transparência exigidos pela Lei Geral de Proteção de Dados (LGPD).
          </p>

          <section className="space-y-2">
            <h2 className="text-lg font-bold">1. Papéis no tratamento de dados</h2>
            <p className="text-sm text-[#374151] leading-relaxed">
              Em relação aos dados dos <strong>clientes finais (tomadores de serviço)</strong> cadastrados para emissão de NFS-e, a empresa assinante atua como <strong>Controladora</strong> e o NotaClara atua como <strong>Operador</strong>, tratando os dados estritamente para emitir, armazenar e enviar os documentos fiscais solicitados.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold">2. Certificado Digital A1 e senhas</h2>
            <p className="text-sm text-[#374151] leading-relaxed">
              Senhas de acesso são armazenadas com hash criptográfico forte (`scrypt` com salt exclusivo). Certificados Digitais A1 (`.pfx`) e respectivas senhas fiscais são cifrados com <strong>AES-256-GCM</strong> antes da gravação no banco de dados e nunca são retornados pela API para o navegador.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold">3. Guarda obrigatória dos XMLs (5 anos)</h2>
            <p className="text-sm text-[#374151] leading-relaxed">
              Conforme o Código Tributário Nacional (art. 173 e 174), os arquivos XML das Notas Fiscais de Serviço emitidas e canceladas devem ser conservados pelo prazo mínimo de 5 anos. Por isso, clientes com notas emitidas não podem ter seu histórico fiscal apagado antes desse período.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold">4. Direitos do titular e portabilidade</h2>
            <p className="text-sm text-[#374151] leading-relaxed">
              A qualquer momento, dentro do menu <strong>Ajustes → Central LGPD</strong>, o responsável pela empresa pode exportar um arquivo JSON completo com os dados cadastrais, clientes, serviços, resumo de notas e logs de auditoria.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold">5. Suboperadores e integrações</h2>
            <ul className="list-disc pl-5 text-sm text-[#374151] space-y-1">
              <li>Hospedagem e banco de dados em nuvem (Vercel / PostgreSQL gerenciado).</li>
              <li>Armazenamento de arquivos XML (Google Drive em pastas isoladas por CNPJ).</li>
              <li>Processamento de pagamentos recorrentes (Mercado Pago).</li>
              <li>Disparo de e-mails transacionais (Resend ou servidor SMTP configurado).</li>
              <li>Envio de notificações via WhatsApp (somente quando acionado pelo usuário).</li>
            </ul>
          </section>
        </div>
      </main>
    </div>
  );
}
