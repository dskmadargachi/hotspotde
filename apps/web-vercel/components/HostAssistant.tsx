"use client";
import { useState } from "react";
import { Bot, Send } from "lucide-react";
import { Card } from "@/components/ui";
type Msg = { role: "user" | "assistant"; text: string };
export default function HostAssistant({ context }: { context?: string }) {
  const [msgs, setMsgs] = useState<Msg[]>([{ role: "assistant", text: "Namaste! Main aapka Hotspot De assistant hoon. Earnings, payout ya router ki dikkat — kuch bhi poochhiye." }]);
  const [input, setInput] = useState(""); const [busy, setBusy] = useState(false);
  async function send(e: React.FormEvent) {
    e.preventDefault(); const q = input.trim(); if (!q || busy) return;
    setInput(""); setMsgs((m) => [...m, { role: "user", text: q }]); setBusy(true);
    try {
      const res = await fetch("/api/ai/host-assistant", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: q, context, history: msgs.slice(-6) }) });
      const data = await res.json().catch(() => ({}));
      setMsgs((m) => [...m, { role: "assistant", text: data.reply || data.error || "Sorry, abhi jawab nahi mil paaya. Thodi der baad try karein." }]);
    } catch { setMsgs((m) => [...m, { role: "assistant", text: "Network error. Internet check karke phir try karein." }]); }
    finally { setBusy(false); }
  }
  return (
    <Card>
      <h2 className="flex items-center gap-2.5 font-bold">
        <span aria-hidden className="grid h-9 w-9 place-items-center rounded-2xl bg-coal text-white"><Bot size={18} /></span>
        AI Host Assistant <span className="text-xs font-medium text-ink/45">Hinglish / English</span>
      </h2>
      <div className="mt-4 max-h-72 space-y-2 overflow-y-auto" aria-live="polite">
        {msgs.map((m, i) => (
          <p key={i} className={`max-w-[85%] rounded-3xl px-3.5 py-2.5 text-sm leading-relaxed ${m.role === "user" ? "ml-auto bg-coal text-white" : "bg-appbg"}`}>{m.text}</p>
        ))}
        {busy && <p className="text-sm text-ink/50">Soch raha hoon…</p>}
      </div>
      <form onSubmit={send} className="mt-4 flex items-center gap-2">
        <label className="sr-only" htmlFor="assistant-q">Ask the assistant</label>
        <input id="assistant-q" value={input} onChange={(e) => setInput(e.target.value)} placeholder="e.g. Is mahine kitni earning hui?"
          className="min-w-0 flex-1 rounded-full bg-appbg px-4 py-3 text-sm outline-none ring-accent/40 focus:ring-2" />
        <button disabled={busy} aria-label="Send" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-coal text-white disabled:opacity-50">
          <Send size={17} aria-hidden />
        </button>
      </form>
    </Card>
  );
}
