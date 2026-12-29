'use client';

import { useState, useRef, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import {
  HelpCircle,
  X,
  Send,
  RotateCcw,
  Loader2,
  MessageCircle,
} from 'lucide-react';
import { SUPPORT_WHATSAPP_DISPLAY, SUPPORT_WHATSAPP_URL } from '@/lib/support';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

const QUICK_PROMPTS = [
  'Como emitir minha 1ª NFS-e?',
  'Como subir o Certificado A1?',
  'Como colocar Pix na nota?',
  'Como funciona OS e Agenda?',
];

function renderFormattedText(text: string) {
  const lines = text.split('\n');
  return lines.map((line, i) => {
    const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    return (
      <span key={i} className="block min-h-[0.4rem]">
        {parts.map((part, j) => {
          if (part.startsWith('**') && part.endsWith('**')) {
            return (
              <strong key={j} className="font-semibold text-[#14181f]">
                {part.slice(2, -2)}
              </strong>
            );
          }
          if (part.startsWith('`') && part.endsWith('`')) {
            return (
              <code
                key={j}
                className="font-mono text-[11px] bg-[#f1efe8] px-1 py-0.5 rounded text-[#0f6e56]"
              >
                {part.slice(1, -1)}
              </code>
            );
          }
          return <span key={j}>{part}</span>;
        })}
      </span>
    );
  });
}

export function HelpChatWidget() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (open && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, loading, open]);

  useEffect(() => {
    if (open) {
      const t = window.setTimeout(() => inputRef.current?.focus(), 60);
      return () => window.clearTimeout(t);
    }
  }, [open]);

  async function sendMessage(rawText?: string) {
    const text = (rawText ?? input).trim();
    if (!text || loading) return;

    setError('');
    setInput('');
    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: text,
    };
    const nextHistory = [...messages, userMsg].slice(-10);
    setMessages(nextHistory);
    setLoading(true);

    try {
      const res = await fetch('/api/ai/help', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextHistory.map((m) => ({
            role: m.role,
            content: m.content,
          })),
          currentPath: pathname,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Não foi possível obter resposta agora.');
        return;
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          content: String(data.reply || '').trim(),
        },
      ]);
    } catch {
      setError('Falha de rede. Verifique sua conexão e tente novamente.');
    } finally {
      setLoading(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  }

  return (
    <div className="fixed right-3.5 bottom-20 lg:bottom-5 z-30 flex flex-col items-end gap-2">
      {open && (
        <section
          aria-label="Chat de ajuda do Selo NFS"
          className="w-[calc(100vw-1.75rem)] sm:w-[370px] h-[470px] max-h-[70dvh] rounded-2xl bg-[#ffffff] border border-[#dcd7cb] shadow-[0_14px_40px_rgba(20,24,31,0.16)] flex flex-col overflow-hidden"
        >
          {/* Cabeçalho compacto */}
          <div className="px-4 py-3 bg-[#faf9f5] border-b border-[#e4e1d8] flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-8 h-8 rounded-full bg-[#ecf6f2] border border-[#bdded3] text-[#0f6e56] flex items-center justify-center shrink-0">
                <HelpCircle className="w-4 h-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-[#14181f] leading-tight truncate">
                  Ajuda Selo NFS
                </h2>
                <p className="text-[11px] text-[#6e7582] leading-tight truncate">
                  Tire dúvidas sobre o sistema
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setMessages([]);
                    setError('');
                  }}
                  title="Limpar conversa"
                  aria-label="Limpar conversa"
                  className="p-1.5 rounded-lg text-[#6e7582] hover:bg-[#eae7de] hover:text-[#14181f] cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                title="Fechar ajuda"
                aria-label="Fechar ajuda"
                className="p-1.5 rounded-lg text-[#6e7582] hover:bg-[#eae7de] hover:text-[#14181f] cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Lista de mensagens */}
          <div
            ref={listRef}
            className="flex-1 overflow-y-auto px-3.5 py-3 space-y-3 bg-[#f7f6f2]/60"
          >
            {messages.length === 0 ? (
              <div className="space-y-3">
                <div className="p-3 rounded-xl bg-white border border-[#e4e1d8] text-xs text-[#374151] leading-relaxed">
                  Olá! Sou o assistente de ajuda do <strong>Selo NFS</strong>. Posso orientar você sobre emissão de NFS-e, Certificado A1, Pix, clientes, OS, Agenda e planos.
                </div>
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold text-[#6e7582] px-0.5">
                    Perguntas rápidas:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_PROMPTS.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => sendMessage(prompt)}
                        className="text-left text-xs px-2.5 py-1.5 rounded-lg bg-white border border-[#dcd7cb] text-[#14181f] hover:border-[#0f6e56] hover:bg-[#ecf6f2] hover:text-[#0f6e56] transition-colors cursor-pointer"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-[13px] leading-relaxed space-y-1 ${
                      m.role === 'user'
                        ? 'bg-[#0f6e56] text-white rounded-br-sm'
                        : 'bg-white border border-[#e4e1d8] text-[#272b33] rounded-bl-sm'
                    }`}
                  >
                    {m.role === 'assistant'
                      ? renderFormattedText(m.content)
                      : m.content}
                  </div>
                </div>
              ))
            )}

            {loading && (
              <div className="flex justify-start">
                <div className="inline-flex items-center gap-2 rounded-2xl rounded-bl-sm bg-white border border-[#e4e1d8] px-3.5 py-2 text-xs text-[#525866]">
                  <Loader2 className="w-3.5 h-3.5 text-[#0f6e56] animate-spin" aria-hidden="true" />
                  Consultando...
                </div>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="p-2.5 rounded-lg bg-[#fef3f2] border border-[#f5ccc8] text-xs text-[#b42318]"
              >
                {error}
              </div>
            )}
          </div>

          {/* Entrada + link discreto para suporte humano */}
          <div className="p-2.5 bg-white border-t border-[#e4e1d8] space-y-2 shrink-0">
            <div className="flex items-end gap-2">
              <label htmlFor="selo-help-input" className="visually-hidden">
                Escreva sua dúvida sobre o Selo NFS
              </label>
              <textarea
                ref={inputRef}
                id="selo-help-input"
                rows={1}
                maxLength={600}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Digite sua dúvida sobre o app..."
                className="flex-1 resize-none max-h-24 rounded-xl border border-[#dcd7cb] bg-[#faf9f5] px-3 py-2 text-xs sm:text-sm text-[#14181f] focus:outline-none focus:border-[#0f6e56] focus:bg-white"
              />
              <button
                type="button"
                disabled={loading || !input.trim()}
                onClick={() => sendMessage()}
                aria-label="Enviar dúvida"
                className="h-9 w-9 rounded-xl bg-[#0f6e56] text-white flex items-center justify-center shrink-0 hover:bg-[#0b5643] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div className="flex items-center justify-between gap-2 px-1 text-[10px] text-[#6e7582]">
              <span>Responde somente sobre o Selo NFS</span>
              <a
                href={SUPPORT_WHATSAPP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-[#0f6e56] hover:underline whitespace-nowrap"
              >
                <MessageCircle className="w-3 h-3" aria-hidden="true" />
                {SUPPORT_WHATSAPP_DISPLAY}
              </a>
            </div>
          </div>
        </section>
      )}

      {/* Botão flutuante discreto */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={open ? 'Fechar chat de ajuda' : 'Abrir chat de ajuda'}
        title="Ajuda do Selo NFS"
        className="h-10 w-10 sm:w-auto sm:px-3.5 rounded-full bg-white/95 backdrop-blur border border-[#dcd7cb] text-[#0f6e56] shadow-sm hover:border-[#0f6e56] hover:bg-[#ecf6f2] inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-all cursor-pointer"
      >
        {open ? (
          <X className="w-4 h-4" aria-hidden="true" />
        ) : (
          <>
            <HelpCircle className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">Ajuda</span>
          </>
        )}
      </button>
    </div>
  );
}
