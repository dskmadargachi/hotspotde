"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { MessageCircle, Send, Wifi, X } from "lucide-react";
import { useRole } from "@/components/RoleProvider";
import { useLang } from "@/components/LanguageProvider";
import { getSupabase } from "@/lib/supabase";

type Msg = { role: "user" | "assistant"; text: string };

const STR = {
  en: {
    title: "Hotspot De help", online: "Online — replies instantly",
    greetGuest: "Hi! I can help with your pack, data left, payment or OTP. Ask me anything.",
    greetHost: "Hi! I can help with your earnings, guests, router or payout. Ask me anything.",
    greetAdmin: "Hi admin! Ask me anything, or open the Admin panel to manage.",
    greetVisitor: "Hi! Ask me about packs, prices, or how Hotspot De works.",
    placeholder: "Type your question…", send: "Send", close: "Close chat", open: "Open help chat",
    error: "Network error. Please try again.", thinking: "Thinking…",
    quickGuest: ["How much data do I have left?", "Payment failed, what to do?", "OTP not coming"],
    quickHost: ["How much did I earn this month?", "How do I get payout?", "Router offline, what to do?"],
    quickVisitor: ["What are the pack prices?", "How do I buy a pack?", "I want to share my Wi-Fi"],
    stuckTitle: "Stuck? I can help", intro: "Hi, I'm the Hotspot De assistant — how can I help you?",
  },
  bn: {
    title: "Hotspot De সাহায্য", online: "অনলাইন — সঙ্গে সঙ্গে উত্তর",
    greetGuest: "হাই! আপনার প্যাক, বাকি ডেটা, পেমেন্ট বা OTP নিয়ে সাহায্য করতে পারি। জিজ্ঞেস করুন।",
    greetHost: "হাই! আপনার আয়, গেস্ট, রাউটার বা পেআউট নিয়ে সাহায্য করতে পারি। জিজ্ঞেস করুন।",
    greetAdmin: "হাই অ্যাডমিন! কিছু জিজ্ঞেস করুন, বা Admin panel থেকে manage করুন।",
    greetVisitor: "হাই! প্যাক, দাম, বা Hotspot De কীভাবে কাজ করে জিজ্ঞেস করুন।",
    placeholder: "আপনার প্রশ্ন লিখুন…", send: "পাঠান", close: "চ্যাট বন্ধ করুন", open: "সাহায্য চ্যাট খুলুন",
    error: "নেটওয়ার্ক সমস্যা। আবার চেষ্টা করুন।", thinking: "ভাবছি…",
    quickGuest: ["আমার কত ডেটা বাকি আছে?", "পেমেন্ট ফেল হয়েছে, কী করবো?", "OTP আসছে না"],
    quickHost: ["এই মাসে কত আয় হলো?", "পেআউট কীভাবে পাবো?", "রাউটার অফলাইন, কী করবো?"],
    quickVisitor: ["প্যাকের দাম কত?", "প্যাক কীভাবে কিনবো?", "আমি Wi-Fi শেয়ার করতে চাই"],
    stuckTitle: "আটকে গেছেন? আমি সাহায্য করছি", intro: "হাই, আমি Hotspot De assistant — কীভাবে সাহায্য করতে পারি?",
  },
  hi: {
    title: "Hotspot De मदद", online: "ऑनलाइन — तुरंत जवाब",
    greetGuest: "नमस्ते! आपके पैक, बचे डेटा, पेमेंट या OTP में मदद कर सकता हूँ। पूछिए।",
    greetHost: "नमस्ते! आपकी कमाई, गेस्ट, राउटर या पेआउट में मदद कर सकता हूँ। पूछिए।",
    greetAdmin: "नमस्ते एडमिन! कुछ पूछिए, या Admin panel से manage कीजिए।",
    greetVisitor: "नमस्ते! पैक, कीमत, या Hotspot De कैसे काम करता है, पूछिए।",
    placeholder: "अपना सवाल लिखिए…", send: "भेजें", close: "चैट बंद करें", open: "मदद चैट खोलें",
    error: "नेटवर्क समस्या। फिर कोशिश कीजिए।", thinking: "सोच रहा हूँ…",
    quickGuest: ["मेरा कितना डेटा बचा है?", "पेमेंट फेल हुआ, क्या करूँ?", "OTP नहीं आ रहा"],
    quickHost: ["इस महीने कितनी कमाई हुई?", "पेआउट कैसे मिलेगा?", "राउटर ऑफलाइन है, क्या करूँ?"],
    quickVisitor: ["पैक की कीमत क्या है?", "पैक कैसे खरीदूँ?", "मैं Wi-Fi शेयर करना चाहता हूँ"],
    stuckTitle: "अटक गए? मैं मदद करता हूँ", intro: "नमस्ते, मैं Hotspot De assistant हूँ — कैसे मदद करूँ?",
  },
} as const;

export default function ChatWidget() {
  const { role, guestSession, hostSession, adminMode } = useRole();
  const { lang } = useLang();
  const pathname = usePathname();
  const s = STR[lang] ?? STR.en;
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [stuck, setStuck] = useState<string | null>(null);
  const [intro, setIntro] = useState(false);
  const dismissIntro = () => { setIntro(false); try { localStorage.setItem("hotspotde-chat-intro-seen", "1"); } catch { /* ignore */ } };
  useEffect(() => {
    try { if (localStorage.getItem("hotspotde-chat-intro-seen")) return; } catch { return; }
    const show = setTimeout(() => setIntro(true), 1200);
    const hide = setTimeout(() => setIntro(false), 1200 + 9000);
    return () => { clearTimeout(show); clearTimeout(hide); };
  }, []);
  const scrollRef = useRef<HTMLDivElement>(null);
  const swipeY = useRef<number | null>(null);
  const seenStuck = useRef<Set<string>>(new Set());
  // Draggable floating button: pos = top-left in px, null = default corner.
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const BTN = 48;
  const signedIn = role === "host" || role === "admin" || !!guestSession;
  const NAV_CLEAR = signedIn ? 92 : 56; // clear bottom nav only when it is shown
  // The button may only live in the lower part of the screen — never in
  // or near the header (a saved top position once parked it there).
  const topMin = () => Math.max(160, Math.floor(window.innerHeight * 0.4));
  const clampPos = (x: number, y: number) => {
    const maxY = Math.max(topMin(), window.innerHeight - BTN - NAV_CLEAR);
    return {
      x: Math.min(Math.max(8, x), Math.max(8, window.innerWidth - BTN - 8)),
      y: Math.min(Math.max(topMin(), y), maxY),
    };
  };
  useEffect(() => {
    try {
      // v2 key: positions saved by the old unclamped drag (incl. in the
      // header) are discarded instead of restored.
      localStorage.removeItem("hotspotde-chat-pos");
      const saved = JSON.parse(localStorage.getItem("hotspotde-chat-pos-v2") || "null");
      if (saved && typeof saved.x === "number" && typeof saved.y === "number"
        && saved.y >= topMin() && saved.x >= 0 && saved.x <= window.innerWidth) {
        setPos(clampPos(saved.x, saved.y));
      }
    } catch { /* ignore */ }
    const onResize = () => setPos((p) => (p ? clampPos(p.x, p.y) : p));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Re-clamp when the bottom nav appears/disappears with sign-in state.
  useEffect(() => {
    setPos((p) => (p ? clampPos(p.x, p.y) : p));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedIn]);
  function onPointerDown(e: React.PointerEvent<HTMLButtonElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    dragRef.current = { startX: e.clientX, startY: e.clientY, origX: rect.left, origY: rect.top, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function onPointerMove(e: React.PointerEvent<HTMLButtonElement>) {
    const d = dragRef.current; if (!d) return;
    const dx = e.clientX - d.startX, dy = e.clientY - d.startY;
    if (!d.moved && Math.hypot(dx, dy) < 6) return;
    d.moved = true;
    setPos(clampPos(d.origX + dx, d.origY + dy));
  }
  function onPointerUp() {
    const d = dragRef.current; dragRef.current = null;
    if (d?.moved) {
      suppressClick.current = true;
      setPos((p) => { if (p) { try { localStorage.setItem("hotspotde-chat-pos-v2", JSON.stringify(p)); } catch { /* ignore */ } } return p; });
    }
  }

  const kind = role === "admin" ? "admin" : role === "host" ? "host" : guestSession ? "guest" : "visitor";
  const greeting = kind === "guest" ? s.greetGuest : kind === "host" ? s.greetHost : kind === "admin" ? s.greetAdmin : s.greetVisitor;
  const quick = kind === "guest" ? s.quickGuest : kind === "host" || kind === "admin" ? s.quickHost : s.quickVisitor;

  useEffect(() => {
    setMsgs((m) => (m.some((x) => x.role === "user") ? m : [{ role: "assistant", text: greeting }]));
  }, [greeting]);
  useEffect(() => { scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" }); }, [msgs, busy, open]);
  useEffect(() => { if (!open) return; const onKey=(e:KeyboardEvent)=>{ if(e.key==="Escape") setOpen(false); }; window.addEventListener("keydown",onKey); document.getElementById("hd-chat-q")?.focus(); return ()=>window.removeEventListener("keydown",onKey); }, [open]);

  // Proactive stuck-help: login page dispatches hd-stuck with a friendly
  // explanation when an error occurs; show it once per error, dismissible.
  useEffect(() => {
    const onStuck = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail;
      if (!detail || seenStuck.current.has(detail)) return;
      seenStuck.current.add(detail);
      setStuck(detail);
    };
    window.addEventListener("hd-stuck", onStuck);
    return () => window.removeEventListener("hd-stuck", onStuck);
  }, []);

  async function send(text?: string) {
    const q = (text ?? input).trim(); if (!q || busy) return;
    setInput(""); setStuck(null);
    setMsgs((m) => [...m, { role: "user", text: q }]); setBusy(true);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (kind === "host" || kind === "admin") {
        if (hostSession) headers["x-host-token"] = hostSession.token;
        if (kind === "admin" && adminMode) headers["x-admin-token"] = adminMode.token;
        const supabase = getSupabase();
        const token = supabase ? (await supabase.auth.getSession()).data.session?.access_token : undefined;
        if (token) headers.Authorization = `Bearer ${token}`;
      } else if (guestSession) {
        headers["x-guest-token"] = guestSession.token;
      }
      const res = await fetch("/api/ai/chat", {
        method: "POST", headers,
        body: JSON.stringify({ message: q, language: lang, page: pathname, history: msgs.slice(-6) }),
        signal: AbortSignal.timeout(20000),
      });
      const data = await res.json().catch(() => ({}));
      setMsgs((m) => [...m, { role: "assistant", text: data.reply || data.error || s.error }]);
    } catch { setInput(q); setMsgs((m) => [...m, { role: "assistant", text: s.error }]); }
    finally { setBusy(false); }
  }

  const onLeft = !!(pos && typeof window !== "undefined" && pos.x < window.innerWidth / 2);
  return (
    <>
      {open && (
        <button aria-hidden tabIndex={-1} onClick={() => setOpen(false)}
          className="hd-fade-in fixed inset-0 z-40 cursor-default bg-black/25 backdrop-blur-[6px]" />
      )}
      {open && (
        <section role="dialog" aria-modal="true" aria-label={s.title}
          style={{ transformOrigin: onLeft ? "bottom left" : "bottom right" }}
          className="hd-chat-in fixed inset-x-3 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-50 mx-auto flex h-[min(58dvh,30rem)] max-h-[calc(100dvh-7.5rem)] w-auto max-w-[22rem] flex-col overflow-hidden rounded-[2rem] border border-white/60 bg-white/75 shadow-[0_24px_60px_rgba(23,26,33,0.28)] backdrop-blur-2xl backdrop-saturate-150">
          <header
            onTouchStart={(e) => { swipeY.current = e.touches[0].clientY; }}
            onTouchEnd={(e) => { if (swipeY.current !== null && e.changedTouches[0].clientY - swipeY.current > 60) setOpen(false); swipeY.current = null; }}
            className="relative flex shrink-0 touch-pan-x items-center gap-3 border-b border-white/40 bg-coal/85 px-4 py-3 text-white backdrop-blur-xl">
            <span aria-hidden className="absolute left-1/2 top-1.5 h-1 w-9 -translate-x-1/2 rounded-full bg-white/30" />
            <span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-white/15 ring-1 ring-white/20">
              <Wifi size={20} aria-hidden />
              <span aria-hidden className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-green-400 ring-2 ring-coal" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-bold leading-tight">{s.title}</p>
              <p className="text-xs text-white/70">{s.online}</p>
            </div>
            <button aria-label={s.close} onClick={() => setOpen(false)} className="hd-tap grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/15 ring-1 ring-white/25"><X size={18} /></button>
          </header>
          <div ref={scrollRef} className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3.5" aria-live="polite">
            {msgs.map((m, i) => (
              <p key={i} className={`hd-pop max-w-[88%] whitespace-pre-wrap rounded-3xl px-3.5 py-2.5 text-sm leading-relaxed ${m.role === "user" ? "ml-auto rounded-br-md bg-coal/90 text-white backdrop-blur" : "rounded-bl-md bg-white/85 shadow-sm ring-1 ring-white/60 backdrop-blur"}`}>{m.text}</p>
            ))}
            {busy && (
              <p className="flex items-center gap-1.5 px-2 text-sm text-ink/65" aria-label={s.thinking}>
                {[0, 1, 2].map((i) => <span key={i} aria-hidden className="hd-typing-dot h-1.5 w-1.5 rounded-full bg-ink/50" style={{ animationDelay: `${i * 0.15}s` }} />)}
              </p>
            )}
            {!msgs.some((m) => m.role === "user") && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {quick.map((q) => (
                  <button key={q} onClick={() => send(q)} className="hd-tap inline-flex min-h-11 items-center rounded-full bg-white/75 px-3.5 py-2 text-xs font-semibold shadow-sm ring-1 ring-white/70 backdrop-blur">{q}</button>
                ))}
              </div>
            )}
          </div>
          <form onSubmit={(e) => { e.preventDefault(); send(); }} className="flex shrink-0 items-center gap-2 border-t border-white/50 bg-white/50 p-3 backdrop-blur-xl">
            <label className="sr-only" htmlFor="hd-chat-q">{s.placeholder}</label>
            <input id="hd-chat-q" value={input} onChange={(e) => setInput(e.target.value)} placeholder={s.placeholder} autoComplete="off"
              className="min-w-0 flex-1 rounded-full bg-white/85 px-4 py-2.5 text-base outline-none ring-accent/40 backdrop-blur focus:ring-2 sm:text-sm" />
            <button disabled={busy} aria-label={s.send} className="hd-tap grid h-11 w-11 shrink-0 place-items-center rounded-full bg-coal text-white shadow-lg disabled:opacity-50">
              <Send size={16} aria-hidden />
            </button>
          </form>
        </section>
      )}
      <div className="fixed z-50 h-12 w-12"
        style={pos ? { left: pos.x, top: pos.y } : { right: 12, bottom: signedIn ? "calc(5.75rem + env(safe-area-inset-bottom))" : "calc(1rem + env(safe-area-inset-bottom))" }}>
        {intro && !open && !stuck && (
          <div className={`hd-pop absolute ${pos && pos.y < 180 ? "top-[calc(100%+0.5rem)]" : "bottom-[calc(100%+0.5rem)]"} w-max max-w-[min(15rem,calc(100vw-2rem))] rounded-3xl ${onLeft ? "left-0 rounded-bl-md" : "right-0 rounded-br-md"} border border-white/60 bg-white/85 p-3.5 pr-8 text-sm font-medium leading-relaxed shadow-xl backdrop-blur-xl`}>
            <button onClick={() => { dismissIntro(); setOpen(true); }} className="text-left">{s.intro}</button>
            <button aria-label={s.close} onClick={dismissIntro} className="absolute right-2 top-2 text-ink/65"><X size={16} /></button>
          </div>
        )}
        {stuck && !open && (
          <div className={`hd-pop absolute ${pos && pos.y < 180 ? "top-[calc(100%+0.5rem)]" : "bottom-[calc(100%+0.5rem)]"} w-max max-w-[min(16rem,calc(100vw-2rem))] rounded-3xl ${onLeft ? "left-0 rounded-bl-md" : "right-0 rounded-br-md"} border border-white/60 bg-white/85 p-3.5 pr-8 text-sm leading-relaxed shadow-xl backdrop-blur-xl`}>
            <p className="font-bold">{s.stuckTitle}</p>
            <p className="mt-0.5 text-ink/70">{stuck}</p>
            <button onClick={() => { setOpen(true); send(stuck); }} className="mt-2 font-semibold text-accent underline">
              {s.title} →
            </button>
            <button aria-label={s.close} onClick={() => setStuck(null)} className="absolute right-2 top-2 text-ink/65"><X size={16} /></button>
          </div>
        )}
        <button aria-label={s.open} aria-expanded={open}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
          onClick={() => { if (suppressClick.current) { suppressClick.current = false; return; } setOpen((o) => !o); setStuck(null); dismissIntro(); }}
          className="hd-tap group relative grid h-12 w-12 touch-none select-none place-items-center rounded-full border border-white/30 bg-coal text-white shadow-xl shadow-black/25">
          <span aria-hidden className="hd-chat-ping pointer-events-none absolute inset-0 rounded-full bg-accent/40" />
          <span className="hd-bob relative z-10 grid place-items-center text-white">
            {open ? <X size={22} strokeWidth={2.4} aria-hidden /> : <MessageCircle size={22} strokeWidth={2.4} aria-hidden />}
          </span>
          <span aria-hidden className="absolute right-0.5 top-0.5 h-2.5 w-2.5 rounded-full bg-green-400 ring-2 ring-white" />
        </button>
      </div>
    </>
  );
}
