"use client";
import { useEffect, useRef, useState } from "react";
import { Bot, Send } from "lucide-react";
import { Card } from "@/components/ui";
import { getSupabase } from "@/lib/supabase";
import { useLang } from "@/components/LanguageProvider";
type Msg = { role: "user" | "assistant"; text: string };
export default function HostAssistant({ context }: { context?: string }) {
  const { lang, t } = useLang();
  const [msgs, setMsgs] = useState<Msg[]>([{ role: "assistant", text: t.assistantGreeting }]);
  // Keep the greeting in the chosen language until the host sends a message.
  useEffect(() => {
    setMsgs((m) => (m.some((x) => x.role === "user") ? m : [{ role: "assistant", text: t.assistantGreeting }]));
  }, [t.assistantGreeting]);
  const [input, setInput] = useState(""); const [busy, setBusy] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => { scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" }); }, [msgs, busy]);
  async function send(e: React.FormEvent) {
    e.preventDefault(); const q = input.trim(); if (!q || busy) return;
    setInput(""); setMsgs((m) => [...m, { role: "user", text: q }]); setBusy(true);
    try {
      const supabase = getSupabase();
      const token = supabase ? (await supabase.auth.getSession()).data.session?.access_token : undefined;
      const res = await fetch("/api/ai/host-assistant", { method: "POST",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ message: q, context, history: msgs.slice(-6), language: lang }) });
      const data = await res.json().catch(() => ({}));
      setMsgs((m) => [...m, { role: "assistant", text: data.reply || t.assistantNoReply }]);
    } catch { setMsgs((m) => [...m, { role: "assistant", text: t.assistantNetworkError }]); }
    finally { setBusy(false); }
  }
  return (
    <Card>
      <h2 className="flex items-center gap-2.5 font-bold">
        <span aria-hidden className="hd-bob grid h-9 w-9 place-items-center rounded-2xl bg-coal text-white"><Bot size={18} /></span>
        {t.assistantTitle} <span className="text-xs font-medium text-ink/45">{t.assistantLangs}</span>
      </h2>
      <div ref={scrollRef} className="mt-4 max-h-72 space-y-2 overflow-y-auto scroll-smooth" aria-live="polite">
        {msgs.map((m, i) => (
          <p key={i} className={`hd-pop max-w-[85%] rounded-3xl px-3.5 py-2.5 text-sm leading-relaxed ${m.role === "user" ? "ml-auto bg-coal text-white" : "bg-appbg"}`}>{m.text}</p>
        ))}
        {busy && (
          <p className="flex items-center gap-1.5 text-sm text-ink/50" aria-label={t.assistantThinking}>
            {[0, 1, 2].map((i) => (
              <span key={i} aria-hidden className="hd-typing-dot h-1.5 w-1.5 rounded-full bg-ink/50" style={{ animationDelay: `${i * 0.15}s` }} />
            ))}
          </p>
        )}
      </div>
      <form onSubmit={send} className="mt-4 flex items-center gap-2">
        <label className="sr-only" htmlFor="assistant-q">{t.assistantAskLabel}</label>
        <input id="assistant-q" value={input} onChange={(e) => setInput(e.target.value)} placeholder={t.assistantPlaceholder}
          className="min-w-0 flex-1 rounded-full bg-appbg px-4 py-3 text-sm outline-none ring-accent/40 focus:ring-2" />
        <button disabled={busy} aria-label={t.send} className="group hd-tap grid h-11 w-11 shrink-0 place-items-center rounded-full bg-coal text-white hover:bg-black disabled:opacity-50">
          <Send size={17} aria-hidden className="transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
        </button>
      </form>
    </Card>
  );
}
