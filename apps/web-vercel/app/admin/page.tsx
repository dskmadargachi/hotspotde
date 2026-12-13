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
import { useLang } from "@/components/LanguageProvider";
import { useRole } from "@/components/RoleProvider";

type Stats = {
  hostsTotal: number; routersTotal: number; routersOnline: number;
  sessionsToday: number; sessionsMonth: number;
  revenueMonthPaise: number; hostShareMonthPaise: number;
  payoutsPendingCount: number; payoutsPendingPaise: number;
};
type Host = {
  id: string; name: string | null; email: string | null; phone: string | null;
  upiId: string | null; revenueSharePct: number; sharingEnabled: boolean;
  kycStatus: string | null; accountStatus: string; maxGuests: number; createdAt: string | null;
};
type RouterRow = {
  id: string; name: string | null; gatewayId: string | null; ssid: string | null;
  location: string | null; status: string | null; lastSeenAt: string | null;
  firmware: string | null; hostName: string | null; configVersion: number | null; configAppliedAt: string | null;
};
type Session = {
  id: string; guestRef: string; packId: string | null; amountPaise: number;
  hostSharePaise: number; status: string | null; abuseFlagged: boolean; startedAt: string | null;
  expiresAt: string | null; createdAt: string | null; hostName: string | null;
};
type Payout = {
  id: string; periodStart: string | null; periodEnd: string | null;
  grossPaise: number; hostSharePaise: number; upiId: string | null;
  upiRef: string | null; status: string | null; hostName: string | null;
};
type Dns = { malware: boolean; adult: boolean; gambling: boolean; social: boolean; customBlock: string[]; allow: string[] };
type Global = { defaultSharePct: number; defaultSpeedMbps: number; trialMinutes: number; maintenance: boolean; announcement: string };
type AdminUser = { email: string; name: string | null; avatarUrl: string | null;
  role: string; status: string; createdAt: string | null; lastLoginAt: string | null };
type PackPrice = { id: string; priceInr: number; dataGb: number | null; validityMinutes: number };
type Overview = {
  adminEmail: string;
  me: AdminUser & { permissions: string[] };
  admins: AdminUser[];
  guests: { guestRef: string; sessions: number; spentPaise: number; lastSeenAt: string | null; flagged: boolean }[];
  stats: Stats; hosts: Host[]; routers: RouterRow[];
  sessions: Session[]; payouts: Payout[];
  config: { version: number; dns: Dns; settings: Global; packs: PackPrice[]; updatedBy: string | null; updatedAt: string | null };
  audit: { adminEmail: string | null; action: string | null; target: string | null; createdAt: string | null }[];
  blocked: { guestRef: string; reason: string | null; blockedBy: string | null; createdAt: string | null }[];
  commands: { id: string; command: string | null; status: string | null; routerName: string | null; createdAt: string | null }[];
};

const inr = (paise: number) =>
  "₹" + (paise / 100).toLocaleString("en-IN", { maximumFractionDigits: paise % 100 ? 2 : 0 });
const fmtDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—";
const fmtDateTime = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "—";
const PACK_LABEL: Record<string, string> = { trial10: "Free trial · 5 min", gb1: "1 GB · ₹5", gb2: "2 GB · ₹10", gb3: "3 GB · ₹15", gb10: "10 GB · ₹45", free15: "Free 15 min (old)", hour5: "₹5 · 1 hour (old)", day10: "₹10 · 1 day (old)" };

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

const thCls = "whitespace-nowrap px-3 py-2 text-left text-[11px] font-bold uppercase tracking-wide text-ink/65";
const tdCls = "whitespace-nowrap px-3 py-2.5 text-sm";
const inputCls = "min-h-11 w-24 rounded-full bg-ink/5 px-3 py-2 text-base font-semibold outline-none focus:ring-2 focus:ring-coal/20";
const smallBtnCls = "inline-flex min-h-11 items-center rounded-full bg-coal px-4 py-2 text-[13px] font-semibold text-white transition hover:bg-black disabled:opacity-50";
const ghostBtnCls = "inline-flex min-h-11 items-center rounded-full bg-ink/5 px-4 py-2 text-[13px] font-semibold text-ink transition hover:bg-ink/10 disabled:opacity-50";

export default function AdminPage() {
  const { t } = useLang();
  const { role, email: signedInEmail, adminMode, setAdminMode, exitAdminMode } = useRole();
  const [state, setState] = useState<"loading" | "gate" | "denied" | "error" | "ready">("loading");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [entering, setEntering] = useState(false);
  const [enterError, setEnterError] = useState<string | null>(null);
  const [data, setData] = useState<Overview | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [shareDraft, setShareDraft] = useState<Record<string, string>>({});
  const [upiRefDraft, setUpiRefDraft] = useState<Record<string, string>>({});
  const [tab, setTab] = useState<"overview" | "users" | "roles" | "dns" | "settings" | "audit">("overview");
  const [hostSearch, setHostSearch] = useState("");
  const [dnsDraft, setDnsDraft] = useState<Dns | null>(null);
  const [globalDraft, setGlobalDraft] = useState<Global | null>(null);
  const [packsDraft, setPacksDraft] = useState<PackPrice[] | null>(null);
  const [userSearch, setUserSearch] = useState("");
  const [selectedHost, setSelectedHost] = useState<Host | null>(null);
  const [newAdmin, setNewAdmin] = useState({ name: "", email: "", role: "support", tempPassword: "" });
  const [newHost, setNewHost] = useState({ name: "", email: "", phone: "", tempPassword: "" });
  const [profile, setProfile] = useState({ name: "", avatarUrl: "" });
  const [pw, setPw] = useState({ current: "", next: "" });
  const [tempPw, setTempPw] = useState("");

  const token = useCallback(async () => {
    const supabase = getSupabase();
    if (!supabase) return null;
    return (await supabase.auth.getSession()).data.session?.access_token ?? null;
  }, []);

  const load = useCallback(async () => {
    // Host mode never loads admin data: deliberate admin mode required.
    if (!adminMode) { setState("gate"); return; }
    const t = await token();
    if (!t) { setAdminMode(null); setState("gate"); return; }
    try {
      const res = await fetch("/api/admin", { headers: { Authorization: `Bearer ${t}`, "x-admin-token": adminMode.token } });
      if (res.status === 401) { setAdminMode(null); setState("gate"); return; }
      if (res.status === 403) { setState("denied"); return; }
      if (!res.ok) { setState("error"); return; }
      const ov = (await res.json()) as Overview;
      setData(ov); setDnsDraft(ov.config.dns); setGlobalDraft(ov.config.settings); setPacksDraft(ov.config.packs); setProfile({ name: ov.me.name ?? '', avatarUrl: ov.me.avatarUrl ?? '' });
      setState("ready");
    } catch { setState("error"); }
  }, [token, adminMode, setAdminMode]);

  useEffect(() => { if (role !== null) load(); }, [load, role]);
  useEffect(() => { if (signedInEmail && !adminEmail) setAdminEmail(signedInEmail); }, [signedInEmail, adminEmail]);

  async function enterAdmin(e: React.FormEvent) {
    e.preventDefault();
    setEntering(true); setEnterError(null);
    try {
      const res = await fetch("/api/admin/enter", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: adminEmail.trim(), password: adminPassword }),
      });
      const j = await res.json().catch(() => ({})) as { email?: string; token?: string; expiresAt?: number; code?: string };
      if (!res.ok || !j.token || !j.email || !j.expiresAt) {
        setEnterError(j.code === "forbidden" ? t.adminNotAllowed : t.adminWrongPassword);
        return;
      }
      // Establish the matching Supabase session, then switch role fully.
      const supabase = getSupabase();
      if (supabase) await supabase.auth.signInWithPassword({ email: adminEmail.trim(), password: adminPassword });
      setAdminPassword("");
      setAdminMode({ email: j.email, token: j.token, expiresAt: j.expiresAt });
    } catch { setEnterError(t.adminWrongPassword); }
    finally { setEntering(false); }
  }
  function exitAdmin() { setData(null); void exitAdminMode(); }

  const act = useCallback(async (key: string, body: Record<string, unknown>, doneMsg: string) => {
    if (busy) return;
    const destructive = ["block_guest","terminate_session","router_command","suspend_host","mark_payout_paid","set_role","suspend_admin"].includes(String(body.action));
    if (destructive && !window.confirm("Are you sure? This action takes effect immediately.")) return;
    setBusy(key);
    const t = await token();
    if (!t || !adminMode) { setBusy(null); setAdminMode(null); setState("gate"); return; }
    setNotice(null);
    try {
      const res = await fetch("/api/admin", {
        method: "POST",
        headers: { Authorization: `Bearer ${t}`, "x-admin-token": adminMode.token, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (res.status === 401) { setAdminMode(null); setState("gate"); return; }
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { error?: string };
        setNotice(j.error ?? "Action failed. Please retry.");
        return;
      }
      const j = (await res.json().catch(() => ({}))) as { note?: string };
      setNotice(j.note ?? doneMsg);
      await load();
    } catch { setNotice("Network error. Please retry."); }
    finally { setBusy(null); }
  }, [token, load, adminMode, setAdminMode, busy]);

  if (state === "loading") {
    return (<div className="space-y-4 pt-2" aria-busy="true" aria-label="Loading admin panel">
      <Skeleton className="h-10 w-1/2" /><Skeleton className="h-36" />
      <div className="grid grid-cols-2 gap-3"><Skeleton className="h-24" /><Skeleton className="h-24" /></div>
      <Skeleton className="h-52" /></div>);
  }
  if (state === "gate" || state === "denied") {
    return (
      <div className="space-y-4 pt-2">
        <PageHead eyebrow="Hotspot De" title={t.adminMode} subtitle={t.adminSeparateNote} icon={ShieldCheck} />
        <Card>
          <form onSubmit={enterAdmin} className="space-y-3">
            <label className="block text-sm font-semibold">{t.email}
              <input type="email" required autoComplete="username" value={adminEmail}
                onChange={(e) => setAdminEmail(e.target.value)}
                className="mt-1.5 w-full rounded-2xl bg-ink/5 px-4 py-3 text-base font-medium outline-none focus:ring-2 focus:ring-coal/25" />
            </label>
            <label className="block text-sm font-semibold">{t.adminPassword}
              <input type="password" required autoComplete="current-password" value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
                className="mt-1.5 w-full rounded-2xl bg-ink/5 px-4 py-3 text-base font-medium outline-none focus:ring-2 focus:ring-coal/25" />
            </label>
            {enterError && <p role="alert" className="rounded-2xl bg-red-500/10 px-4 py-2.5 text-sm font-medium text-red-700">{enterError}</p>}
            <button type="submit" disabled={entering} aria-busy={entering}
              className="hd-tap flex w-full items-center justify-center gap-2 rounded-full bg-coal py-3.5 text-sm font-semibold text-white disabled:opacity-50">
              {entering ? <Spinner /> : <Lock size={16} aria-hidden />} {t.enterAdminMode}
            </button>
          </form>
          <Link href="/host" className="mt-4 block text-center text-sm font-semibold text-ink/60 underline">{t.backToHost}</Link>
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

  const canDo = (perm: string) => data.me.permissions.includes(perm);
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
            className="hd-tap grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white shadow-soft disabled:opacity-50">
            <RefreshCw size={17} aria-hidden className={refreshing ? "hd-spin" : ""} />
          </button>
        }
      />
      <p className="-mt-2 flex items-center gap-1.5 text-xs font-medium text-ink/65">
        <ShieldCheck size={14} className="text-accent" aria-hidden /> {t.adminMode} · {data.me.name ?? data.adminEmail} · {data.me.role.replace('_', ' ')}
        <button type="button" onClick={exitAdmin} className="ml-auto inline-flex min-h-11 items-center rounded-full bg-ink/5 px-3.5 py-2 text-xs font-bold text-ink">{t.exitAdminMode}</button>
      </p>
      {notice && <Banner tone="success" className="!rounded-2xl !px-4 !py-2.5">{notice}</Banner>}
      <div className="flex gap-1.5 overflow-x-auto rounded-full bg-white p-1.5 shadow-soft" role="tablist" aria-label="Admin sections">
        {([["overview", "Overview"], ["users", "Users"], ["roles", "Roles & admins"], ["dns", "DNS filter"], ["settings", "Settings"], ["audit", "Audit log"]] as const).map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
            className={`min-h-11 flex-1 whitespace-nowrap rounded-full px-3 py-2.5 text-[13px] font-semibold transition ${tab === key ? "bg-coal text-white" : "text-ink/60 hover:bg-ink/5"}`}>
            {label}
          </button>
        ))}
      </div>
      {tab === "users" && (
        <>
        <Card>
          <h2 className="text-lg font-bold tracking-tight">Users</h2>
          <p className="mt-1 text-sm text-ink/65">
            {canDo("users.view_full")
              ? "Super admin view: full host details. Guest numbers are never stored raw (hash only), so guests stay anonymised."
              : "Masked view for your role. Full details are visible to super admin only."}
          </p>
          <input type="search" placeholder="Search hosts and guests…" aria-label="Search users"
            className="mt-3 w-full rounded-full bg-ink/5 px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-coal/20"
            value={userSearch} onChange={(e) => setUserSearch(e.target.value)} />
          <ul className="mt-2 divide-y divide-ink/5">
            {data.hosts.filter((h) => !userSearch || [h.name, h.email, h.phone].join(" ").toLowerCase().includes(userSearch.toLowerCase())).map((h) => (
              <li key={h.id} className="py-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">{h.name ?? "Host"}</span>
                  <StatusPill status={h.accountStatus} />
                  <span className="text-ink/65">{h.email ?? ""} · {h.phone ?? ""}{h.upiId ? ` · ${h.upiId}` : ""}</span>
                  <button type="button" className={`${ghostBtnCls} ml-auto`}
                    onClick={() => setSelectedHost(selectedHost?.id === h.id ? null : h)}>
                    {selectedHost?.id === h.id ? "Close" : "Details"}</button>
                </div>
                {selectedHost?.id === h.id && (
                  <div className="mt-3 space-y-3 rounded-2xl bg-ink/[0.03] p-3">
                    <p className="text-ink/60">Share {h.revenueSharePct}% · Max guests {h.maxGuests} · KYC {h.kycStatus ?? "—"} · Joined {fmtDate(h.createdAt)} · Sharing {h.sharingEnabled ? "on" : "off"}</p>
                    {canDo("users.edit") && (
                      <span className="flex flex-wrap gap-2">
                        <input aria-label="Host name" className={`${inputCls} !w-40`} defaultValue={h.name ?? ""} id={`hn-${h.id}`} />
                        <input aria-label="Host UPI" className={`${inputCls} !w-44`} defaultValue={h.upiId ?? ""} id={`hu-${h.id}`} placeholder="UPI ID" />
                        <button type="button" className={smallBtnCls} disabled={busy === `edit-${h.id}`}
                          onClick={() => act(`edit-${h.id}`, { action: "edit_host", hostId: h.id,
                            name: (document.getElementById(`hn-${h.id}`) as HTMLInputElement)?.value,
                            upiId: (document.getElementById(`hu-${h.id}`) as HTMLInputElement)?.value }, "Host updated.")}>Save host</button>
                      </span>)}
                    {canDo("users.reset_password") && (
                      <span className="flex flex-wrap items-center gap-2">
                        <input aria-label="Temporary password (optional)" type="text" className={`${inputCls} !w-52`}
                          placeholder="Temp password (optional)" value={tempPw} onChange={(e) => setTempPw(e.target.value)} />
                        <button type="button" className={ghostBtnCls} disabled={busy === `reset-${h.id}`}
                          onClick={() => act(`reset-${h.id}`, { action: "reset_host_password", hostId: h.id, tempPassword: tempPw }, "Password reset done.")}>
                          Reset password</button>
                        <span className="text-xs text-ink/65">Blank = email reset link to host.</span>
                      </span>)}
                    {canDo("users.suspend") && (
                      <span className="flex gap-2">
                        {h.accountStatus !== "suspended"
                          ? <button type="button" className={ghostBtnCls} disabled={busy === `hs-${h.id}`}
                              onClick={() => act(`hs-${h.id}`, { action: "host_status", hostId: h.id, status: "suspended" }, "Host suspended.")}>Suspend host</button>
                          : <button type="button" className={ghostBtnCls} disabled={busy === `hs-${h.id}`}
                              onClick={() => act(`hs-${h.id}`, { action: "host_status", hostId: h.id, status: "approved" }, "Host unsuspended.")}>Unsuspend host</button>}
                      </span>)}
                  </div>)}
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <h2 className="text-lg font-bold tracking-tight">Guests ({data.guests.length})</h2>
          <ul className="mt-2 divide-y divide-ink/5">
            {data.guests.filter((g) => !userSearch || g.guestRef.includes(userSearch.toLowerCase())).map((g) => (
              <li key={g.guestRef} className="flex flex-wrap items-center gap-2 py-2.5 text-sm">
                <span className="font-mono text-xs">{g.guestRef}</span>
                {g.flagged && <StatusPill status="flagged" />}
                <span className="text-ink/65">{g.sessions} sessions · spent {inr(g.spentPaise)} · last {fmtDateTime(g.lastSeenAt)}</span>
              </li>
            ))}
            {data.guests.length === 0 && <li className="py-3 text-sm text-ink/65">No guests yet.</li>}
          </ul>
          <p className="mt-2 text-xs text-ink/65">Terminate / flag / block a guest from Recent guest sessions on Overview.</p>
        </Card>
        </>
      )}
      {tab === "roles" && (
        <>
        <Card>
          <h2 className="text-lg font-bold tracking-tight">My profile</h2>
          <div className="mt-3 flex items-center gap-3">
            {profile.avatarUrl
              ? <img src={profile.avatarUrl} alt="" className="h-12 w-12 rounded-full object-cover" />
              : <span className="grid h-12 w-12 place-items-center rounded-full bg-coal font-bold text-white">
                  {(profile.name || data.adminEmail).slice(0, 1).toUpperCase()}</span>}
            <div className="text-sm"><p className="font-semibold">{profile.name || data.adminEmail}</p>
              <p className="capitalize text-ink/65">{data.me.role.replace("_", " ")} · {data.adminEmail}</p></div>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-semibold">Name
              <input className="mt-1.5 w-full rounded-full bg-ink/5 px-4 py-2.5 text-sm outline-none"
                value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} /></label>
            <label className="text-sm font-semibold">Profile photo (small image)
              <input type="file" accept="image/*" className="mt-1.5 w-full text-sm"
                onChange={(e) => { const f = e.target.files?.[0]; if (!f) return;
                  const r = new FileReader();
                  r.onload = () => setProfile((p) => ({ ...p, avatarUrl: String(r.result) }));
                  r.readAsDataURL(f); }} /></label>
          </div>
          <button type="button" className={`${smallBtnCls} mt-4`} disabled={busy === "profile"}
            onClick={() => act("profile", { action: "update_profile", name: profile.name, avatarUrl: profile.avatarUrl || undefined }, "Profile saved.")}>
            Save profile</button>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-semibold">Current password
              <input type="password" autoComplete="current-password" className="mt-1.5 w-full rounded-full bg-ink/5 px-4 py-2.5 text-sm outline-none"
                value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></label>
            <label className="text-sm font-semibold">New password
              <input type="password" autoComplete="new-password" className="mt-1.5 w-full rounded-full bg-ink/5 px-4 py-2.5 text-sm outline-none"
                value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /></label>
          </div>
          <button type="button" className={`${ghostBtnCls} mt-3`} disabled={busy === "chpw"}
            onClick={() => act("chpw", { action: "change_own_password", currentPassword: pw.current, newPassword: pw.next }, "Password changed.")}>
            Change my password</button>
          <p className="mt-3 text-xs text-ink/65">Your activity is in the Audit log tab{canDo("audit.view_all") ? " (super admin sees everyone)" : " (your actions only)"}.</p>
        </Card>
        <Card>
          <h2 className="text-lg font-bold tracking-tight">Admins & roles</h2>
          <p className="mt-1 text-sm text-ink/65">Super admin: everything. Admin: hosts/guests/routers/payouts/DNS, masked details. Support: view + terminate/flag sessions.</p>
          <ul className="mt-3 divide-y divide-ink/5">
            {data.admins.map((a) => (
              <li key={a.email} className="flex flex-wrap items-center gap-2 py-3 text-sm">
                {a.avatarUrl
                  ? <img src={a.avatarUrl} alt="" className="h-9 w-9 rounded-full object-cover" />
                  : <span className="grid h-9 w-9 place-items-center rounded-full bg-ink/10 font-bold">{(a.name || a.email).slice(0, 1).toUpperCase()}</span>}
                <span><span className="font-semibold">{a.name ?? a.email}</span>
                  <span className="block text-xs text-ink/65">{a.email} · last login {fmtDateTime(a.lastLoginAt)}</span></span>
                <StatusPill status={a.status} />
                {canDo("roles.manage") ? (
                  <span className="ml-auto flex flex-wrap gap-1.5">
                    <select aria-label={`Role for ${a.email}`} className="rounded-full bg-ink/5 px-3 py-1.5 text-xs font-semibold"
                      value={a.role}
                      onChange={(e) => act(`role-${a.email}`, { action: "set_role", email: a.email, role: e.target.value }, "Role updated.")}>
                      <option value="super_admin">Super admin</option>
                      <option value="admin">Admin</option>
                      <option value="support">Support</option>
                    </select>
                    {a.status === "active"
                      ? <button type="button" className={ghostBtnCls} disabled={busy === `ast-${a.email}`}
                          onClick={() => act(`ast-${a.email}`, { action: "admin_status", email: a.email, status: "suspended" }, "Admin suspended.")}>Suspend</button>
                      : <button type="button" className={ghostBtnCls} disabled={busy === `ast-${a.email}`}
                          onClick={() => act(`ast-${a.email}`, { action: "admin_status", email: a.email, status: "active" }, "Admin unsuspended.")}>Unsuspend</button>}
                  </span>
                ) : <span className="ml-auto text-xs font-semibold capitalize text-ink/65">{a.role.replace("_", " ")}</span>}
              </li>
            ))}
          </ul>
        </Card>
        {canDo("users.create") && (
          <>
          <Card>
            <h2 className="text-lg font-bold tracking-tight">Create admin account</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <input aria-label="New admin name" placeholder="Name" className="rounded-full bg-ink/5 px-4 py-2.5 text-sm outline-none"
                value={newAdmin.name} onChange={(e) => setNewAdmin({ ...newAdmin, name: e.target.value })} />
              <input aria-label="New admin email" placeholder="Email" type="email" className="rounded-full bg-ink/5 px-4 py-2.5 text-sm outline-none"
                value={newAdmin.email} onChange={(e) => setNewAdmin({ ...newAdmin, email: e.target.value })} />
              <select aria-label="New admin role" className="rounded-full bg-ink/5 px-4 py-2.5 text-sm font-semibold"
                value={newAdmin.role} onChange={(e) => setNewAdmin({ ...newAdmin, role: e.target.value })}>
                <option value="support">Support</option><option value="admin">Admin</option>
                <option value="super_admin">Super admin</option></select>
              <input aria-label="Temporary password" placeholder="Temp password (8+ chars)" type="text" className="rounded-full bg-ink/5 px-4 py-2.5 text-sm outline-none"
                value={newAdmin.tempPassword} onChange={(e) => setNewAdmin({ ...newAdmin, tempPassword: e.target.value })} />
            </div>
            <button type="button" className={`${smallBtnCls} mt-4`} disabled={busy === "create-admin"}
              onClick={() => act("create-admin", { action: "create_admin", ...newAdmin }, "Admin account created.")}>
              Create admin</button>
          </Card>
          <Card>
            <h2 className="text-lg font-bold tracking-tight">Create host account</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <input aria-label="New host name" placeholder="Name" className="rounded-full bg-ink/5 px-4 py-2.5 text-sm outline-none"
                value={newHost.name} onChange={(e) => setNewHost({ ...newHost, name: e.target.value })} />
              <input aria-label="New host email" placeholder="Email" type="email" className="rounded-full bg-ink/5 px-4 py-2.5 text-sm outline-none"
                value={newHost.email} onChange={(e) => setNewHost({ ...newHost, email: e.target.value })} />
              <input aria-label="New host mobile" placeholder="Mobile (10 digit)" inputMode="numeric" className="rounded-full bg-ink/5 px-4 py-2.5 text-sm outline-none"
                value={newHost.phone} onChange={(e) => setNewHost({ ...newHost, phone: e.target.value })} />
              <input aria-label="Host temporary password" placeholder="Temp password (8+ chars)" type="text" className="rounded-full bg-ink/5 px-4 py-2.5 text-sm outline-none"
                value={newHost.tempPassword} onChange={(e) => setNewHost({ ...newHost, tempPassword: e.target.value })} />
            </div>
            <button type="button" className={`${smallBtnCls} mt-4`} disabled={busy === "create-host"}
              onClick={() => act("create-host", { action: "create_host", ...newHost }, "Host account created.")}>
              Create host</button>
          </Card>
          </>
        )}
        </>
      )}
      {tab === "dns" && dnsDraft && (
        <Card>
          <h2 className="text-lg font-bold tracking-tight">DNS filtering</h2>
          <p className="mt-1 text-sm text-ink/65">
            Config version {data.config.version}
            {data.config.updatedAt ? ` · updated ${fmtDateTime(data.config.updatedAt)}` : ""}
            {data.config.updatedBy ? ` by ${data.config.updatedBy}` : ""}.
            Routers apply this automatically on their next check-in
            {data.routers.length === 0 ? " — no router registered yet, so nothing to push to until router setup." : "."}
          </p>
          <div className="mt-4 space-y-3">
            {([["malware", "Malware & phishing"], ["adult", "Adult sites"], ["gambling", "Gambling"], ["social", "Social media (optional)"]] as const).map(([key, label]) => (
              <div key={key} className="flex items-center justify-between">
                <span className="font-semibold">{label}</span>
                <button type="button" role="switch" aria-checked={dnsDraft[key]} aria-label={label}
                  onClick={() => setDnsDraft({ ...dnsDraft, [key]: !dnsDraft[key] })}
                  className={`relative h-7 w-12 rounded-full transition before:absolute before:-inset-y-2.5 before:inset-x-0 before:content-[''] ${dnsDraft[key] ? "bg-accent" : "bg-ink/15"}`}>
                  <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${dnsDraft[key] ? "left-6" : "left-1"}`} />
                </button>
              </div>
            ))}
          </div>
          <label className="mt-5 block text-sm font-semibold" htmlFor="dns-block">Custom blocklist (one domain per line)</label>
          <textarea id="dns-block" rows={4} className="mt-1.5 w-full rounded-2xl bg-ink/5 px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-coal/20"
            value={dnsDraft.customBlock.join("\n")}
            onChange={(e) => setDnsDraft({ ...dnsDraft, customBlock: e.target.value.split("\n") })} />
          <label className="mt-4 block text-sm font-semibold" htmlFor="dns-allow">Allowlist (never blocked, one per line)</label>
          <textarea id="dns-allow" rows={3} className="mt-1.5 w-full rounded-2xl bg-ink/5 px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-coal/20"
            value={dnsDraft.allow.join("\n")}
            onChange={(e) => setDnsDraft({ ...dnsDraft, allow: e.target.value.split("\n") })} />
          <button type="button" className={`${smallBtnCls} mt-4 !px-5 !py-2.5 !text-sm`} disabled={busy === "dns" || !canDo("dns.edit")}
            onClick={() => act("dns", { action: "save_dns", dns: dnsDraft }, "DNS config saved. Routers apply it on next check-in.")}>
            Save DNS config
          </button>
          <p className="mt-3 text-xs text-ink/65">
            Applied on routers: {data.routers.length === 0 ? "no routers yet" :
              data.routers.map((r) => `${r.name ?? "router"}: v${r.configVersion ?? "—"}`).join(" · ")}
          </p>
        </Card>
      )}
      {tab === "settings" && globalDraft && (
        <Card>
          <h2 className="text-lg font-bold tracking-tight">Global settings</h2>
          <p className="mt-1 text-sm text-ink/65">Defaults for new hosts and the portal. Config version {data.config.version}.</p>
          <div className="mt-4 grid grid-cols-3 gap-3">
            <label className="text-sm font-semibold">Host share %
              <input type="number" min={0} max={100} className={`${inputCls} mt-1.5 !w-full`}
                value={globalDraft.defaultSharePct}
                onChange={(e) => setGlobalDraft({ ...globalDraft, defaultSharePct: Number(e.target.value) })} /></label>
            <label className="text-sm font-semibold">Speed Mbps
              <input type="number" min={1} max={100} className={`${inputCls} mt-1.5 !w-full`}
                value={globalDraft.defaultSpeedMbps}
                onChange={(e) => setGlobalDraft({ ...globalDraft, defaultSpeedMbps: Number(e.target.value) })} /></label>
            <label className="text-sm font-semibold">Trial minutes
              <input type="number" min={1} max={120} className={`${inputCls} mt-1.5 !w-full`}
                value={globalDraft.trialMinutes}
                onChange={(e) => setGlobalDraft({ ...globalDraft, trialMinutes: Number(e.target.value) })} /></label>
          </div>
          <div className="mt-5 flex items-center justify-between">
            <span className="font-semibold">Maintenance mode</span>
            <button type="button" role="switch" aria-checked={globalDraft.maintenance} aria-label="Maintenance mode"
              onClick={() => setGlobalDraft({ ...globalDraft, maintenance: !globalDraft.maintenance })}
              className={`relative h-7 w-12 rounded-full transition before:absolute before:-inset-y-2.5 before:inset-x-0 before:content-[''] ${globalDraft.maintenance ? "bg-amber-500" : "bg-ink/15"}`}>
              <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${globalDraft.maintenance ? "left-6" : "left-1"}`} />
            </button>
          </div>
          <label className="mt-4 block text-sm font-semibold" htmlFor="announce">Announcement banner (shown on portal)</label>
          <input id="announce" type="text" maxLength={200} placeholder="e.g. New packs are live"
            className="mt-1.5 w-full rounded-full bg-ink/5 px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-coal/20"
            value={globalDraft.announcement}
            onChange={(e) => setGlobalDraft({ ...globalDraft, announcement: e.target.value })} />
          {canDo("packs.edit") && packsDraft && (
            <div className="mt-6">
              <h3 className="font-bold">Pack prices</h3>
              <p className="mt-1 text-xs text-ink/65">Super admin only. Saved to platform config (versioned).</p>
              <div className="mt-3 space-y-2">
                {packsDraft.map((pk, i) => (
                  <div key={pk.id} className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="w-20 font-semibold">{pk.id}</span>
                    <label>₹ <input type="number" min={0} className={inputCls} value={pk.priceInr}
                      onChange={(e) => setPacksDraft(packsDraft.map((x, j) => j === i ? { ...x, priceInr: Number(e.target.value) } : x))} /></label>
                    <label>GB <input type="number" min={0} step="0.5" className={inputCls} value={pk.dataGb ?? ""}
                      placeholder="—"
                      onChange={(e) => setPacksDraft(packsDraft.map((x, j) => j === i ? { ...x, dataGb: e.target.value === "" ? null : Number(e.target.value) } : x))} /></label>
                    <label>Valid mins <input type="number" min={1} className={`${inputCls} !w-28`} value={pk.validityMinutes}
                      onChange={(e) => setPacksDraft(packsDraft.map((x, j) => j === i ? { ...x, validityMinutes: Number(e.target.value) } : x))} /></label>
                  </div>
                ))}
              </div>
              <button type="button" className={`${smallBtnCls} mt-3`} disabled={busy === "packs"}
                onClick={() => act("packs", { action: "save_packs", packs: packsDraft }, "Pack prices saved.")}>
                Save pack prices</button>
            </div>
          )}
          <button type="button" className={`${smallBtnCls} mt-4 !px-5 !py-2.5 !text-sm`} disabled={busy === "global" || !canDo("settings.edit")}
            onClick={() => act("global", { action: "save_global", settings: globalDraft }, "Global settings saved.")}>
            Save settings
          </button>
        </Card>
      )}
      {tab === "audit" && (
        <Card className="!p-0 overflow-hidden">
          <h2 className="px-5 pt-5 text-lg font-bold tracking-tight">Admin audit log</h2>
          <ul className="divide-y divide-ink/5 px-5 pb-3">
            {data.audit.map((a, i) => (
              <li key={i} className="py-2.5 text-sm">
                <span className="font-semibold">{a.action}</span>
                <span className="text-ink/65"> · {a.adminEmail} · {fmtDateTime(a.createdAt)}</span>
              </li>
            ))}
            {data.audit.length === 0 && <li className="py-3 text-sm text-ink/65">No admin actions yet.</li>}
          </ul>
        </Card>
      )}
      {tab !== "overview" ? null : (<>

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
            <Icon size={18} className="text-ink/65" aria-hidden />
            <p className="mt-2 text-xs font-medium text-ink/65">{label}</p>
            <p className="mt-0.5 text-lg font-bold tracking-tight">{value}</p>
          </div>
        ))}
      </div>

      <Card className="!p-0 overflow-hidden">
        <h2 className="px-5 pt-5 text-lg font-bold tracking-tight">Hosts ({data.hosts.length})</h2>
        <div className="px-5 pt-3">
          <input type="search" placeholder="Search name, email, phone…" aria-label="Search hosts"
            className="w-full rounded-full bg-ink/5 px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-coal/20"
            value={hostSearch} onChange={(e) => setHostSearch(e.target.value)} />
        </div>
        <div className="overflow-x-auto pb-3">
          <table className="w-full border-collapse">
            <thead><tr>
              <th className={thCls}>Host</th><th className={thCls}>Phone</th>
              <th className={thCls}>Share %</th><th className={thCls}>Sharing</th>
              <th className={thCls}>KYC</th><th className={thCls}>Account</th><th className={thCls}>Joined</th>
            </tr></thead>
            <tbody>
              {data.hosts.filter((h) => !hostSearch || [h.name, h.email, h.phone].join(' ').toLowerCase().includes(hostSearch.toLowerCase())).map((h) => (
                <tr key={h.id} className="border-t border-ink/5">
                  <td className={tdCls}>
                    <span className="font-semibold">{h.name ?? "—"}</span>
                    <span className="block text-xs text-ink/65">{h.email ?? ""}{h.upiId ? ` · ${h.upiId}` : ""}</span>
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
                      className={`relative h-7 w-12 rounded-full transition before:absolute before:-inset-y-2.5 before:inset-x-0 before:content-[''] disabled:opacity-50 ${h.sharingEnabled ? "bg-accent" : "bg-ink/15"}`}>
                      <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${h.sharingEnabled ? "left-6" : "left-1"}`} />
                    </button>
                  </td>
                  <td className={tdCls}><StatusPill status={h.kycStatus} /></td>
                  <td className={tdCls}>
                    <StatusPill status={h.accountStatus} />
                    <span className="mt-1.5 flex gap-1.5">
                      {h.accountStatus !== "approved" && (
                        <button type="button" className={ghostBtnCls} disabled={busy === `host-status-${h.id}`}
                          onClick={() => act(`host-status-${h.id}`, { action: "host_status", hostId: h.id, status: "approved" }, "Host approved.")}>Approve</button>)}
                      {h.accountStatus !== "suspended" && (
                        <button type="button" className={ghostBtnCls} disabled={busy === `host-status-${h.id}`}
                          onClick={() => act(`host-status-${h.id}`, { action: "host_status", hostId: h.id, status: "suspended" }, "Host suspended. Sharing turned off.")}>Suspend</button>)}
                    </span>
                  </td>
                  <td className={tdCls}>{fmtDate(h.createdAt)}</td>
                </tr>
              ))}
              {data.hosts.length === 0 && (
                <tr><td className={`${tdCls} text-ink/65`} colSpan={7}>No hosts yet.</td></tr>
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
              <th className={thCls}>SSID / Location</th><th className={thCls}>Config</th><th className={thCls}>Command</th>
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
                    <span className="block text-xs text-ink/65">{r.gatewayId ?? ""}{r.firmware ? ` · ${r.firmware}` : ""}</span>
                  </td>
                  <td className={tdCls}>{r.hostName ?? "—"}</td>
                  <td className={tdCls}><StatusPill status={r.status} /></td>
                  <td className={tdCls}>{fmtDateTime(r.lastSeenAt)}</td>
                  <td className={tdCls}>{[r.ssid, r.location].filter(Boolean).join(" · ") || "—"}</td>
                  <td className={tdCls}>{r.configVersion ? `v${r.configVersion}` : "not applied yet"}
                    {r.configAppliedAt && <span className="block text-xs text-ink/65">{fmtDateTime(r.configAppliedAt)}</span>}</td>
                  <td className={tdCls}><span className="flex gap-1.5">
                    <button type="button" className={ghostBtnCls} disabled={busy === `cmd-${r.id}`}
                      onClick={() => act(`cmd-${r.id}`, { action: "router_command", routerId: r.id, command: "config_refresh" }, "Config refresh queued — router applies it on next check-in.")}>Refresh config</button>
                    <button type="button" className={ghostBtnCls} disabled={busy === `cmd-${r.id}`}
                      onClick={() => act(`cmd-${r.id}`, { action: "router_command", routerId: r.id, command: "restart" }, "Restart queued — router applies it on next check-in.")}>Restart</button>
                  </span></td>
                </tr>
              ))}
              {data.routers.length === 0 && (
                <tr><td className={`${tdCls} text-ink/65`} colSpan={7}>No routers registered yet. Commands queue here and apply at router check-in.</td></tr>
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
              <th className={thCls}>Started</th><th className={thCls}>Expires</th><th className={thCls}>Actions</th>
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
                  <td className={tdCls}><span className="flex flex-wrap gap-1.5">
                    {(g.status === "approved" || g.status === "active") && (
                      <button type="button" className={ghostBtnCls} disabled={busy === `sess-${g.id}`}
                        onClick={() => act(`sess-${g.id}`, { action: "terminate_session", sessionId: g.id }, "Session terminated.")}>Terminate</button>)}
                    <button type="button" className={ghostBtnCls} disabled={busy === `sess-${g.id}`}
                      onClick={() => act(`sess-${g.id}`, { action: "flag_session", sessionId: g.id }, g.abuseFlagged ? "Abuse flag removed." : "Session flagged for abuse review.")}>
                      {g.abuseFlagged ? "Unflag" : "Flag abuse"}</button>
                    <button type="button" className={ghostBtnCls} disabled={busy === `sess-${g.id}`}
                      onClick={() => act(`sess-${g.id}`, { action: "block_guest", sessionId: g.id }, "Guest blocked and session terminated.")}>Block guest</button>
                  </span></td>
                </tr>
              ))}
              {data.sessions.length === 0 && (
                <tr><td className={`${tdCls} text-ink/65`} colSpan={9}>No guest sessions yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {data.blocked.length > 0 && (
        <Card>
          <h2 className="text-lg font-bold tracking-tight">Blocked guests ({data.blocked.length})</h2>
          <ul className="mt-2 divide-y divide-ink/5">
            {data.blocked.map((b) => (
              <li key={b.guestRef} className="flex items-center justify-between py-2.5 text-sm">
                <span><span className="font-mono text-xs">{b.guestRef}</span>
                  <span className="block text-xs text-ink/65">{b.reason ?? ""} · {fmtDateTime(b.createdAt)}</span></span>
                <button type="button" className={ghostBtnCls} disabled={busy === `unblock-${b.guestRef}`}
                  onClick={() => act(`unblock-${b.guestRef}`, { action: "unblock_guest", guestRef: b.guestRef }, "Guest unblocked.")}>Unblock</button>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {data.commands.length > 0 && (
        <Card>
          <h2 className="text-lg font-bold tracking-tight">Router commands</h2>
          <p className="mt-1 text-xs text-ink/65">Queued commands apply when the router next checks in.</p>
          <ul className="mt-2 divide-y divide-ink/5">
            {data.commands.map((c) => (
              <li key={c.id} className="flex items-center justify-between py-2.5 text-sm">
                <span className="font-semibold capitalize">{(c.command ?? "").replace("_", " ")}</span>
                <span className="text-ink/65">{c.routerName ?? ""} · {fmtDateTime(c.createdAt)}</span>
                <StatusPill status={c.status} />
              </li>
            ))}
          </ul>
        </Card>
      )}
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
                    {p.upiRef && <span className="block text-xs text-ink/65">Ref: {p.upiRef}</span>}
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
                <tr><td className={`${tdCls} text-ink/65`} colSpan={7}>No payouts yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
      </>)}
    </div>
  );
}
