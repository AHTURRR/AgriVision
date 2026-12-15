import React, { useEffect, useRef, useState } from 'react';
import { Bot, Send, X, Sparkles } from 'lucide-react';
import { AgentMessage, AgentTone } from '../types';
import { agentApi } from '../services/api';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  diagnosisId?: number | string;
  agentTone: AgentTone;
  initialPrompt?: string | null;
  onClearInitialPrompt?: () => void;
}

export const AiAgentDrawer: React.FC<Props> = ({
  isOpen,
  onClose,
  diagnosisId,
  agentTone,
  initialPrompt,
  onClearInitialPrompt,
}) => {
  const [messages, setMessages] = useState<AgentMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        'Halo! Saya **AgriVision AI Agent**. Silakan tanyakan apa saja mengenai hasil analisis AI tanaman, pembacaan sensor IoT lapangan, atau rekomendasi jurnal agronomi.',
      timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
      mode: 'local_knowledge',
    },
  ]);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([
    'Jelaskan hasil analisis AI terakhir saya',
    'Evaluasi kondisi sensor IoT lapangan terbaru',
    'Jurnal apa yang relevan dengan penyakit ini?',
  ]);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    agentApi
      .suggestions(diagnosisId)
      .then((items) => {
        if (items.length > 0) setSuggestions(items);
      })
      .catch(() => {});
  }, [isOpen, diagnosisId]);

  useEffect(() => {
    if (isOpen && initialPrompt) {
      setInput(initialPrompt);
      onClearInitialPrompt?.();
    }
  }, [isOpen, initialPrompt, onClearInitialPrompt]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isSending]);

  if (!isOpen) return null;

  const handleSend = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || isSending) return;

    const userMsg: AgentMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
    };
    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    if (!textOverride) setInput('');
    setIsSending(true);

    const assistantId = `a-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      {
        id: assistantId,
        role: 'assistant',
        content: '',
        timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
        mode: 'llm',
      },
    ]);

    try {
      const streamPayload = {
        message: text,
        diagnosis_id: diagnosisId,
        preferred_tone: agentTone,
        history: nextMessages.slice(-8).map((m) => ({ role: m.role, content: m.content })),
      };
      let streamedText = '';
      let finalMeta: Awaited<ReturnType<typeof agentApi.chatStream>> = null;
      try {
        finalMeta = await agentApi.chatStream(streamPayload, (delta) => {
          streamedText += delta;
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, content: streamedText } : m))
          );
        });
      } catch {
        // Fall back to standard JSON endpoint if SSE stream fails
      }

      if (finalMeta) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  content: finalMeta.reply || streamedText,
                  mode: finalMeta.mode === 'llm_cloud' ? 'llm' : finalMeta.mode,
                  model: finalMeta.model,
                }
              : m
          )
        );
        if (finalMeta.suggestions?.length > 0) {
          setSuggestions(finalMeta.suggestions);
        }
      } else if (!streamedText) {
        const res = await agentApi.chat(streamPayload);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  content: res.reply,
                  mode: res.mode === 'llm_cloud' ? 'llm' : res.mode,
                  model: res.model,
                }
              : m
          )
        );
        if (res.suggestions?.length > 0) {
          setSuggestions(res.suggestions);
        }
      }
    } catch (err: any) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? {
                ...m,
                content:
                  err?.response?.data?.message ||
                  'Tidak dapat terhubung ke backend AI Agent. Pastikan Anda sudah login dan server Laravel aktif.',
                mode: 'local_knowledge',
              }
            : m
        )
      );
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="AgriVision AI Agent"
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex justify-end"
    >
      <div className="w-full max-w-md bg-[#F8FAF8] h-full flex flex-col border-l border-[#E2E8F0] shadow-2xl">
        <div className="bg-white px-4 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#14532D] text-white flex items-center justify-center shrink-0">
              <Bot className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-[#0F172A] truncate">AgriVision AI Agent</h2>
              <p className="text-[11px] text-[#64748B] truncate">
                Mode: {agentTone === 'agronomis' ? 'Agronomis' : 'Petani'} • Konteks Kebun Aktif
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup AI Agent"
            className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center hover:bg-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 flex flex-col gap-3">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col max-w-[88%] ${
                msg.role === 'user' ? 'self-end items-end' : 'self-start items-start'
              }`}
            >
              <div
                className={`rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed whitespace-pre-wrap ${
                  msg.role === 'user'
                    ? 'bg-[#14532D] text-white rounded-br-xs'
                    : 'bg-white border border-[#E2E8F0] text-[#0F172A] rounded-bl-xs'
                }`}
              >
                {msg.content}
              </div>
              <span className="text-[10px] text-[#64748B] mt-1 px-1">
                {msg.timestamp}
                {msg.role === 'assistant' && msg.mode
                  ? ` • ${msg.mode === 'llm' ? 'LLM' : 'Agronomi Lokal'}`
                  : ''}
              </span>
            </div>
          ))}
          {isSending && (
            <div className="self-start bg-white border border-[#E2E8F0] rounded-2xl px-3.5 py-2 text-xs text-[#64748B] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 animate-pulse text-[#16A34A]" />
              <span>Sedang menganalisis konteks kebun...</span>
            </div>
          )}
        </div>

        <div className="px-3.5 py-2 bg-white border-t border-[#E2E8F0] flex gap-1.5 overflow-x-auto">
          {suggestions.map((s, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => handleSend(s)}
              className="px-2.5 py-1.5 rounded-full bg-[#DCFCE7]/70 border border-[#BBF7D0] text-[11px] font-semibold text-[#14532D] whitespace-nowrap shrink-0 hover:bg-[#DCFCE7]"
            >
              {s}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="p-3 bg-white border-t border-[#E2E8F0] flex items-center gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Tulis pertanyaan tentang tanaman atau IoT..."
            className="flex-1 h-10 px-3.5 rounded-xl bg-slate-50 border border-[#E2E8F0] text-xs sm:text-sm focus:outline-none focus:border-[#14532D]"
          />
          <button
            type="submit"
            disabled={!input.trim() || isSending}
            aria-label="Kirim pesan"
            className="h-10 px-3.5 rounded-xl bg-[#14532D] text-white text-xs font-bold flex items-center gap-1 disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
