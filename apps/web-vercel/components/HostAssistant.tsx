"use client";
import { useState } from "react";
type Msg = { role: "user" | "assistant"; text: string };
export default function HostAssistant({ context }: { context?: string }) {
  const [msgs, setMsgs] = useState<Msg[]>([{ role: "assistant", text: "Namaste! Main aapka Hotspot De assistant hoon. Earnings, payout ya router ki dikkat — kuch bhi poochhiye. 🙏" }]);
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
    <section aria-label="AI Host Assistant" className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/5">
      <h2 className="font-semibold">🤖 AI Host Assistant <span className="text-xs font-normal text-ink/50">Hinglish / English</span></h2>
      <div className="mt-3 max-h-72 space-y-2 overflow-y-auto" aria-live="polite">
        {msgs.map((m, i) => (
          <p key={i} className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${m.role === "user" ? "ml-auto bg-leaf-600 text-white" : "bg-leaf-50"}`}>{m.text}</p>
        ))}
        {busy && <p className="text-sm text-ink/50">Soch raha hoon…</p>}
      </div>
      <form onSubmit={send} className="mt-3 flex gap-2">
        <label className="sr-only" htmlFor="assistant-q">Ask the assistant</label>
        <input id="assistant-q" value={input} onChange={(e) => setInput(e.target.value)} placeholder="e.g. Is mahine kitni earning hui?"
          className="min-w-0 flex-1 rounded-xl border border-leaf-100 px-3 py-2.5 text-sm" />
        <button disabled={busy} className="rounded-xl bg-marigold-500 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">Send</button>
      </form>
    </section>
  );
}
