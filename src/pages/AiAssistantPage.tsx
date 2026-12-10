import React, { useState } from 'react';
import { Send, Bot, ShieldAlert } from 'lucide-react';
import { api, getApiError } from '../services/api';

interface Message {
  role: 'user' | 'model';
  text: string;
  isError?: boolean;
}

const SUGGESTIONS = [
  'Summarize today’s overall hospital operational status and key priorities.',
  'Explain our current revenue collection vs pending receivables trend.',
  'Summarize pharmacy stock alerts and medicines expiring soon.',
  'Analyze appointment workload by department and bed occupancy rates.',
];

export default function AiAssistantPage() {
  const [messages, setMessages] = useState<Message[]>([
    {
      role: 'model',
      text: 'Hello. I am the MediCare HMS Administrative Assistant. Ask me to summarize de-identified operational metrics, revenue trends, appointment throughput, pharmacy stock alerts, or MediCare HMS workflows.',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  const sendQuestion = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    const history = messages.filter((m) => !m.isError).slice(-6);
    setMessages((prev) => [...prev, { role: 'user', text: trimmed }]);
    setInput('');
    setLoading(true);

    try {
      const res = await api.post('/ai/assistant', { question: trimmed, history });
      setMessages((prev) => [...prev, { role: 'model', text: res.data.answer }]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'model',
          text: getApiError(err, 'Unable to reach the Gemini AI service. Please verify GEMINI_API_KEY in Settings > Secrets.'),
          isError: true,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5 max-w-4xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">AI Hospital Administration Assistant</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Server-side Gemini analytics over strictly de-identified aggregate operational metrics
        </p>
      </div>

      {/* Clinical Governance Disclosure */}
      <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-4 flex items-start gap-3 text-xs text-amber-950">
        <ShieldAlert className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong>Clinical & DPDP Safeguard:</strong> This assistant processes only de-identified aggregate counts (no patient names, phone numbers, or clinical PII) and does not diagnose patients, prescribe medications, recommend treatments, or modify medical records.
        </p>
      </div>

      {/* Quick Operational Prompts */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            type="button"
            disabled={loading}
            onClick={() => sendQuestion(s)}
            className="text-left px-4 py-3 bg-white border border-slate-200 rounded-xl hover:border-[#2563EB] hover:bg-blue-50/30 text-xs font-medium text-slate-700 transition-colors"
          >
            {s}
          </button>
        ))}
      </div>

      {/* Conversation Box */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col h-[500px]">
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.map((m, idx) => (
            <div key={idx} className={`flex gap-3 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              {m.role === 'model' && (
                <div className="w-8 h-8 rounded-lg bg-[#2563EB]/10 text-[#2563EB] flex items-center justify-center shrink-0">
                  <Bot className="w-4 h-4" />
                </div>
              )}
              <div
                className={`max-w-[82%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                  m.role === 'user'
                    ? 'bg-[#2563EB] text-white'
                    : m.isError
                    ? 'bg-red-50 border border-red-200 text-[#DC2626]'
                    : 'bg-slate-50 border border-slate-200 text-slate-800'
                }`}
              >
                {m.text}
              </div>
            </div>
          ))}
          {loading && (
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Bot className="w-4 h-4 text-[#2563EB] animate-pulse" />
              Analyzing live de-identified hospital operations...
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendQuestion(input);
          }}
          className="p-3 border-t border-slate-200 bg-slate-50 flex items-center gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about revenue trends, bed occupancy, pharmacy stock, or workflows..."
            className="flex-1 px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563EB]"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            Ask
          </button>
        </form>
      </div>
    </div>
  );
}
