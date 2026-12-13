"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ShieldCheck, RefreshCw, Users, Router as RouterIcon, Ticket, IndianRupee,
  Wallet, Clock, Lock, Ban, Wifi, WifiOff,
} from "lucide-react";
import { getSupabase } from "@/lib/supabase";
import { Banner, Card, DarkCard, Eyebrow, PageHead } from "@/components/ui";
import { Reveal, Skeleton, Spinner } from "@/components/motion";

type Stats = {
  hostsTotal: number; routersTotal: number; routersOnline: number;
  sessionsToday: number; sessionsMonth: number;
  revenueMonthPaise: number; hostShareMonthPaise: number;
  payoutsPendingCount: number; payoutsPendingPaise: number;
};
type Host = {
  id: string; name: string | null; email: string | null; phone: string | null;
  upiId: string | null; revenueSharePct: number; sharingEnabled: boolean;
  kycStatus: string | null; createdAt: string | null;
};
type RouterRow = {
  id: string; name: string | null; gatewayId: string | null; ssid: string | null;
  location: string | null; status: string | null; lastSeenAt: string | null;
  firmware: string | null; hostName: string | null;
};
type Session = {
  id: string; guestRef: string; packId: string | null; amountPaise: number;
  hostSharePaise: number; status: string | null; startedAt: string | null;
  expiresAt: string | null; createdAt: string | null; hostName: string | null;
};
type Payout = {
  id: string; periodStart: string | null; periodEnd: string | null;
  grossPaise: number; hostSharePaise: number; upiId: string | null;
  upiRef: string | null; status: string | null; hostName: string | null;
};
type Overview = {
  adminEmail: string; stats: Stats; hosts: Host[]; routers: RouterRow[];
  sessions: Session[]; payouts: Payout[];
};

const inr = (paise: number) =>
  "₹" + (paise / 100).toLocaleString("en-IN", { maximumFractionDigits: paise % 100 ? 2 : 0 });
const fmtDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—";
const fmtDateTime = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "—";
const PACK_LABEL: Record<string, string> = { trial10: "Free trial · 10 min", gb1: "1 GB · ₹5", gb2: "2 GB · ₹10", gb3: "3 GB · ₹15", gb10: "10 GB · ₹45", free15: "Free 15 min (old)", hour5: "₹5 · 1 hour (old)", day10: "₹10 · 1 day (old)" };

function StatusPill({ status }: { status: string | null }) {
  const s = status ?? "—";
  const good = ["online", "active", "approved", "paid", "verified"].includes(s);
  const bad = ["offline", "rejected", "failed", "revoked"].includes(s);
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-bold capitalize ${
      good ? "bg-accent/10 text-accent" : bad ? "bg-red-500/10 text-red-600" : "bg-ink/5 text-ink/60"}`}>
      {s}
    </span>
  );
}

const thCls = "whitespace-nowrap px-3 py-2 text-left text-[11px] font-bold uppercase tracking-wide text-ink/45";
const tdCls = "whitespace-nowrap px-3 py-2.5 text-sm";
const inputCls = "w-20 rounded-full bg-ink/5 px-3 py-1.5 text-sm font-semibold outline-none focus:ring-2 focus:ring-coal/20";
const smallBtnCls = "rounded-full bg-coal px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-black disabled:opacity-50";
const ghostBtnCls = "rounded-full bg-ink/5 px-3.5 py-1.5 text-xs font-semibold text-ink transition hover:bg-ink/10 disabled:opacity-50";

export default function AdminPage() {
  const [state, setState] = useState<"loading" | "signed-out" | "denied" | "error" | "ready">("loading");
  const [data, setData] = useState<Overview | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [shareDraft, setShareDraft] = useState<Record<string, string>>({});
  const [upiRefDraft, setUpiRefDraft] = useState<Record<string, string>>({});

  const token = useCallback(async () => {
    const supabase = getSupabase();
    if (!supabase) return null;
    return (await supabase.auth.getSession()).data.session?.access_token ?? null;
  }, []);

  const load = useCallback(async () => {
    const t = await token();
    if (!t) { setState("signed-out"); return; }
    try {
      const res = await fetch("/api/admin", { headers: { Authorization: `Bearer ${t}` } });
      if (res.status === 401) { setState("signed-out"); return; }
      if (res.status === 403) { setState("denied"); return; }
      if (!res.ok) { setState("error"); return; }
      setData((await res.json()) as Overview);
      setState("ready");
    } catch { setState("error"); }
  }, [token]);

  useEffect(() => { load(); }, [load]);

  const act = useCallback(async (key: string, body: Record<string, unknown>, doneMsg: string) => {
    const t = await token();
    if (!t) { setState("signed-out"); return; }
    setBusy(key); setNotice(null);
    try {
      const res = await fetch("/api/admin", {
        method: "POST",
        headers: { Authorization: `Bearer ${t}`, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { error?: string };
        setNotice(j.error ?? "Action failed. Please retry.");
        return;
      }
      setNotice(doneMsg);
      await load();
    } catch { setNotice("Network error. Please retry."); }
    finally { setBusy(null); }
  }, [token, load]);

  if (state === "loading") {
    return (<div className="space-y-4 pt-2" aria-busy="true" aria-label="Loading admin panel">
      <Skeleton className="h-10 w-1/2" /><Skeleton className="h-36" />
      <div className="grid grid-cols-2 gap-3"><Skeleton className="h-24" /><Skeleton className="h-24" /></div>
      <Skeleton className="h-52" /></div>);
  }
  if (state === "signed-out") {
    return (
      <div className="space-y-4 pt-2">
        <PageHead eyebrow="Hotspot De" title="Admin panel" subtitle="Hosts, routers, revenue and payouts." icon={ShieldCheck} />
        <Card className="text-center">
          <Lock className="hd-bob mx-auto text-ink/40" size={36} aria-hidden />
          <p className="mt-3 font-semibold">Sign in to continue</p>
          <p className="mt-1 text-sm text-ink/55">The admin panel uses your host account sign-in.</p>
          <Link href="/host" className="mt-4 inline-flex rounded-full bg-coal px-5 py-2.5 text-sm font-semibold text-white">
            Go to owner login
          </Link>
        </Card>
      </div>
    );
  }
  if (state === "denied") {
    return (
      <div className="space-y-4 pt-2">
        <PageHead eyebrow="Hotspot De" title="Admin panel" subtitle="Hosts, routers, revenue and payouts." icon={ShieldCheck} />
        <Card className="text-center">
          <Ban className="mx-auto text-red-500" size={36} aria-hidden />
          <p className="mt-3 font-semibold">Access denied</p>
          <p className="mt-1 text-sm text-ink/55">This account is not on the admin allowlist.</p>
        </Card>
      </div>
    );
  }
  if (state === "error" || !data) {
    return (
      <div className="space-y-4 pt-2">
        <PageHead eyebrow="Hotspot De" title="Admin panel" subtitle="Hosts, routers, revenue and payouts." icon={ShieldCheck} />
        <Card className="text-center">
          <p className="font-semibold">Could not load admin data</p>
          <button type="button" onClick={load} className={`${smallBtnCls} mt-4`}>Retry</button>
        </Card>
      </div>
    );
  }

  const s = data.stats;
  const statCards = [
    { icon: Users, label: "Hosts", value: String(s.hostsTotal) },
    { icon: RouterIcon, label: "Routers online", value: `${s.routersOnline} / ${s.routersTotal}` },
    { icon: Ticket, label: "Sessions today", value: String(s.sessionsToday) },
    { icon: Ticket, label: "Sessions this month", value: String(s.sessionsMonth) },
    { icon: Wallet, label: "Host share (month)", value: inr(s.hostShareMonthPaise) },
    { icon: Clock, label: "Pending payouts", value: `${s.payoutsPendingCount} · ${inr(s.payoutsPendingPaise)}` },
  ];

  return (
    <div className="hd-fade-up space-y-4 pt-2">
      <PageHead
        eyebrow="Hotspot De"
        title="Admin panel"
        subtitle="Hosts, routers, revenue and payouts."
        icon={ShieldCheck}
        right={
          <button type="button" aria-label="Refresh" disabled={refreshing}
            onClick={async () => { setRefreshing(true); await load(); setRefreshing(false); }}
            className="hd-tap grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white shadow-soft disabled:opacity-50">
            <RefreshCw size={17} aria-hidden className={refreshing ? "hd-spin" : ""} />
          </button>
        }
      />
      <p className="-mt-2 flex items-center gap-1.5 text-xs font-medium text-ink/50">
        <ShieldCheck size={14} className="text-accent" aria-hidden /> Signed in as {data.adminEmail}
      </p>
      {notice && <Banner tone="success" className="!rounded-2xl !px-4 !py-2.5">{notice}</Banner>}

      <DarkCard>
        <Eyebrow dark>Revenue this month</Eyebrow>
        <p className="mt-1 flex items-center gap-1 text-4xl font-bold tracking-tight">
          <IndianRupee size={30} aria-hidden />{inr(s.revenueMonthPaise).slice(1)}
        </p>
        <p className="mt-1 text-sm text-white/55">
          Host share payable {inr(s.hostShareMonthPaise)} · {s.sessionsMonth} sessions
        </p>
      </DarkCard>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {statCards.map(({ icon: Icon, label, value }) => (
          <div key={label} className="hd-card-hover rounded-3xl bg-white p-4 shadow-soft">
            <Icon size={18} className="text-ink/40" aria-hidden />
            <p className="mt-2 text-xs font-medium text-ink/50">{label}</p>
            <p className="mt-0.5 text-lg font-bold tracking-tight">{value}</p>
          </div>
        ))}
      </div>

      <Card className="!p-0 overflow-hidden">
        <h2 className="px-5 pt-5 text-lg font-bold tracking-tight">Hosts ({data.hosts.length})</h2>
        <div className="overflow-x-auto pb-3">
          <table className="w-full border-collapse">
            <thead><tr>
              <th className={thCls}>Host</th><th className={thCls}>Phone</th>
              <th className={thCls}>Share %</th><th className={thCls}>Sharing</th>
              <th className={thCls}>KYC</th><th className={thCls}>Joined</th>
            </tr></thead>
            <tbody>
              {data.hosts.map((h) => (
                <tr key={h.id} className="border-t border-ink/5">
                  <td className={tdCls}>
                    <span className="font-semibold">{h.name ?? "—"}</span>
                    <span className="block text-xs text-ink/50">{h.email ?? ""}{h.upiId ? ` · ${h.upiId}` : ""}</span>
                  </td>
                  <td className={tdCls}>{h.phone ?? "—"}</td>
                  <td className={tdCls}>
                    <span className="flex items-center gap-1.5">
                      <input
                        type="number" min={0} max={100} step="0.5" inputMode="decimal"
                        aria-label={`Revenue share percent for ${h.name ?? "host"}`}
                        className={inputCls}
                        value={shareDraft[h.id] ?? String(h.revenueSharePct)}
                        onChange={(e) => setShareDraft((d) => ({ ...d, [h.id]: e.target.value }))}
                      />
                      <button type="button" className={ghostBtnCls} disabled={busy === `share-${h.id}`}
                        onClick={() => {
                          const v = Number(shareDraft[h.id] ?? h.revenueSharePct);
                          if (!Number.isFinite(v) || v < 0 || v > 100) { setNotice("Share must be between 0 and 100%."); return; }
                          act(`share-${h.id}`, { action: "set_share", hostId: h.id, revenueSharePct: v }, "Revenue share updated.");
                        }}>
                        Save
                      </button>
                    </span>
                  </td>
                  <td className={tdCls}>
                    <button type="button" role="switch" aria-checked={h.sharingEnabled}
                      aria-label={`Sharing for ${h.name ?? "host"}`}
                      disabled={busy === `share-toggle-${h.id}`}
                      onClick={() => act(`share-toggle-${h.id}`,
                        { action: "toggle_sharing", hostId: h.id, sharingEnabled: !h.sharingEnabled },
                        h.sharingEnabled ? "Sharing turned off." : "Sharing turned on.")}
                      className={`relative h-7 w-12 rounded-full transition disabled:opacity-50 ${h.sharingEnabled ? "bg-accent" : "bg-ink/15"}`}>
                      <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${h.sharingEnabled ? "left-6" : "left-1"}`} />
                    </button>
                  </td>
                  <td className={tdCls}><StatusPill status={h.kycStatus} /></td>
                  <td className={tdCls}>{fmtDate(h.createdAt)}</td>
                </tr>
              ))}
              {data.hosts.length === 0 && (
                <tr><td className={`${tdCls} text-ink/50`} colSpan={6}>No hosts yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="!p-0 overflow-hidden">
        <h2 className="px-5 pt-5 text-lg font-bold tracking-tight">Routers ({data.routers.length})</h2>
        <div className="overflow-x-auto pb-3">
          <table className="w-full border-collapse">
            <thead><tr>
              <th className={thCls}>Router</th><th className={thCls}>Host</th>
              <th className={thCls}>Status</th><th className={thCls}>Last seen</th>
              <th className={thCls}>SSID / Location</th>
            </tr></thead>
            <tbody>
              {data.routers.map((r) => (
                <tr key={r.id} className="border-t border-ink/5">
                  <td className={tdCls}>
                    <span className="flex items-center gap-1.5 font-semibold">
                      {r.status === "online"
                        ? <Wifi size={15} className="text-accent" aria-hidden />
                        : <WifiOff size={15} className="text-ink/35" aria-hidden />}
                      {r.name ?? "—"}
                    </span>
                    <span className="block text-xs text-ink/50">{r.gatewayId ?? ""}{r.firmware ? ` · ${r.firmware}` : ""}</span>
                  </td>
                  <td className={tdCls}>{r.hostName ?? "—"}</td>
                  <td className={tdCls}><StatusPill status={r.status} /></td>
                  <td className={tdCls}>{fmtDateTime(r.lastSeenAt)}</td>
                  <td className={tdCls}>{[r.ssid, r.location].filter(Boolean).join(" · ") || "—"}</td>
                </tr>
              ))}
              {data.routers.length === 0 && (
                <tr><td className={`${tdCls} text-ink/50`} colSpan={5}>No routers registered yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="!p-0 overflow-hidden">
        <h2 className="px-5 pt-5 text-lg font-bold tracking-tight">Recent guest sessions</h2>
        <div className="overflow-x-auto pb-3">
          <table className="w-full border-collapse">
            <thead><tr>
              <th className={thCls}>Guest</th><th className={thCls}>Pack</th>
              <th className={thCls}>Amount</th><th className={thCls}>Host share</th>
              <th className={thCls}>Status</th><th className={thCls}>Host</th>
              <th className={thCls}>Started</th><th className={thCls}>Expires</th>
            </tr></thead>
            <tbody>
              {data.sessions.map((g) => (
                <tr key={g.id} className="border-t border-ink/5">
                  <td className={`${tdCls} font-mono text-xs`}>{g.guestRef}</td>
                  <td className={tdCls}>{PACK_LABEL[g.packId ?? ""] ?? g.packId ?? "—"}</td>
                  <td className={tdCls}>{inr(g.amountPaise)}</td>
                  <td className={tdCls}>{inr(g.hostSharePaise)}</td>
                  <td className={tdCls}><StatusPill status={g.status} /></td>
                  <td className={tdCls}>{g.hostName ?? "—"}</td>
                  <td className={tdCls}>{fmtDateTime(g.startedAt ?? g.createdAt)}</td>
                  <td className={tdCls}>{fmtDateTime(g.expiresAt)}</td>
                </tr>
              ))}
              {data.sessions.length === 0 && (
                <tr><td className={`${tdCls} text-ink/50`} colSpan={8}>No guest sessions yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="!p-0 overflow-hidden">
        <h2 className="px-5 pt-5 text-lg font-bold tracking-tight">Payouts ({data.payouts.length})</h2>
        <div className="overflow-x-auto pb-3">
          <table className="w-full border-collapse">
            <thead><tr>
              <th className={thCls}>Host</th><th className={thCls}>Period</th>
              <th className={thCls}>Gross</th><th className={thCls}>Host share</th>
              <th className={thCls}>UPI</th><th className={thCls}>Status</th>
              <th className={thCls}>Action</th>
            </tr></thead>
            <tbody>
              {data.payouts.map((p) => (
                <tr key={p.id} className="border-t border-ink/5">
                  <td className={`${tdCls} font-semibold`}>{p.hostName ?? "—"}</td>
                  <td className={tdCls}>{p.periodStart ?? "—"} – {p.periodEnd ?? "—"}</td>
                  <td className={tdCls}>{inr(p.grossPaise)}</td>
                  <td className={tdCls}>{inr(p.hostSharePaise)}</td>
                  <td className={tdCls}>
                    {p.upiId ?? "—"}
                    {p.upiRef && <span className="block text-xs text-ink/50">Ref: {p.upiRef}</span>}
                  </td>
                  <td className={tdCls}><StatusPill status={p.status} /></td>
                  <td className={tdCls}>
                    {p.status === "paid" ? (
                      <button type="button" className={ghostBtnCls} disabled={busy === `payout-${p.id}`}
                        onClick={() => act(`payout-${p.id}`,
                          { action: "payout_status", payoutId: p.id, status: "pending" },
                          "Payout marked pending.")}>
                        Mark pending
                      </button>
                    ) : (
                      <span className="flex items-center gap-1.5">
                        <input
                          type="text" placeholder="UPI ref (optional)"
                          aria-label="UPI reference"
                          className={`${inputCls} !w-36`}
                          value={upiRefDraft[p.id] ?? ""}
                          onChange={(e) => setUpiRefDraft((d) => ({ ...d, [p.id]: e.target.value }))}
                        />
                        <button type="button" className={smallBtnCls} disabled={busy === `payout-${p.id}`}
                          onClick={() => act(`payout-${p.id}`,
                            { action: "payout_status", payoutId: p.id, status: "paid", upiRef: upiRefDraft[p.id] ?? "" },
                            "Payout marked paid.")}>
                          Mark paid
                        </button>
                      </span>
                    )}
                  </td>
                </tr>
              ))}
              {data.payouts.length === 0 && (
                <tr><td className={`${tdCls} text-ink/50`} colSpan={7}>No payouts yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
