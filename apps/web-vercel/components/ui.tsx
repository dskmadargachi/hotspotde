import Link from "next/link";
import { ArrowRight, type LucideIcon } from "lucide-react";
import { Spinner } from "@/components/motion";
import type { ReactNode } from "react";

export function Eyebrow({ children, dark = false }: { children: ReactNode; dark?: boolean }) {
  return <p className={`text-[11px] font-bold uppercase tracking-[0.14em] ${dark ? "text-white/50" : "text-ink/45"}`}>{children}</p>;
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`hd-card-hover rounded-3xl bg-white p-5 shadow-card ${className}`}>{children}</section>;
}

export function DarkCard({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`hd-card-hover rounded-3xl bg-coal p-5 text-white shadow-card ${className}`}>{children}</section>;
}

export function DemoBadge({ label = "Demo" }: { label?: string }) {
  return <span className="hd-pop inline-flex items-center rounded-full bg-marigold-400/25 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-marigold-500">{label}</span>;
}

const pillCls = "group hd-tap flex w-full items-center justify-between gap-3 rounded-full bg-coal py-2 pl-5 pr-2 text-left text-sm font-semibold text-white transition hover:bg-black disabled:cursor-not-allowed disabled:opacity-50";
function ArrowCircle({ light = false }: { light?: boolean }) {
  return (
    <span aria-hidden className={`grid h-9 w-9 shrink-0 place-items-center rounded-full transition-transform duration-300 group-hover:translate-x-1 ${light ? "bg-coal text-white" : "bg-white text-coal"}`}>
      <ArrowRight size={17} strokeWidth={2.4} />
    </span>
  );
}
export function PillLink({ href, children, className = "", light = false }: { href: string; children: ReactNode; className?: string; light?: boolean }) {
  return <Link href={href} className={`${pillCls} ${light ? "!bg-white !text-coal" : ""} ${className}`}><span>{children}</span><ArrowCircle light={light} /></Link>;
}
export function PillButton({ children, disabled, loading = false, type = "submit", onClick, className = "" }: {
  children: ReactNode; disabled?: boolean; loading?: boolean; type?: "submit" | "button"; onClick?: () => void; className?: string;
}) {
  return (
    <button type={type} disabled={disabled || loading} aria-busy={loading} onClick={onClick} className={`${pillCls} ${className}`}>
      <span className="flex items-center gap-2">{loading && <Spinner />}{children}</span>
      <ArrowCircle />
    </button>
  );
}

/** Friendly inline banner: slides in; errors also shake once. */
export function Banner({ tone = "error", children, className = "" }:
  { tone?: "error" | "success" | "warn"; children: ReactNode; className?: string }) {
  const styles = {
    error: "bg-red-50 text-red-700 ring-red-200",
    success: "bg-leaf-50 text-leaf-700 ring-leaf-100",
    warn: "bg-amber-50 text-amber-800 ring-amber-200",
  }[tone];
  return (
    <p role={tone === "error" ? "alert" : "status"}
      className={`${tone === "error" ? "hd-banner-error" : "hd-banner"} rounded-3xl p-4 text-sm font-medium ring-1 ${styles} ${className}`}>
      {children}
    </p>
  );
}

export function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="hd-card-hover rounded-3xl bg-white p-4 shadow-soft">
      <p className="text-xs font-medium text-ink/50">{label}</p>
      <p className="mt-1 text-xl font-bold tracking-tight">{value}</p>
    </div>
  );
}

export function ProgressRing({ pct, label, sub, dark = true }: { pct: number; label: string; sub: string; dark?: boolean }) {
  const r = 34, c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, pct));
  return (
    <div className="relative h-24 w-24 shrink-0" role="img" aria-label={`${label} ${sub}`}>
      <svg viewBox="0 0 84 84" className="h-24 w-24 -rotate-90">
        <circle cx="42" cy="42" r={r} fill="none" stroke={dark ? "rgba(255,255,255,0.18)" : "rgba(23,26,33,0.12)"} strokeWidth="7" />
        <circle cx="42" cy="42" r={r} fill="none" stroke={dark ? "#fff" : "#171a21"} strokeWidth="7" strokeLinecap="round" className="hd-ring-anim"
          strokeDasharray={c} strokeDashoffset={c - (clamped / 100) * c} />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div><p className="text-base font-bold leading-none">{label}</p><p className={`mt-1 text-[10px] ${dark ? "text-white/55" : "text-ink/50"}`}>{sub}</p></div>
      </div>
    </div>
  );
}

export function BarChart({ values, labels, highlightLast = true, dark = false }: {
  values: number[]; labels?: string[]; highlightLast?: boolean; dark?: boolean;
}) {
  const max = Math.max(...values, 1);
  const points = values.map((v, i) => `${(i / Math.max(values.length - 1, 1)) * 100},${100 - (v / max) * 88}`).join(" ");
  return (
    <div>
      <div className="relative h-36">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden>
          <polyline points={points} fill="none" stroke={dark ? "rgba(255,255,255,0.55)" : "rgba(23,26,33,0.45)"} strokeWidth="0.7" vectorEffect="non-scaling-stroke" className="hd-draw" style={{ ["--hd-dash" as string]: 220 }} />
        </svg>
        <div className="absolute inset-0 flex items-end gap-[3px]" role="img" aria-label={`Bar chart, latest value ${values[values.length - 1]}`}>
          {values.map((v, i) => (
            <div key={i} className="flex flex-1 items-end justify-center">
              <div
                className={`hd-bar w-full max-w-[14px] rounded-t-md ${highlightLast && i === values.length - 1 ? "bg-accent" : dark ? "bg-white/85" : "bg-coal"}`}
                style={{ height: `${Math.max(6, (v / max) * 100)}%`, animationDelay: `${i * 45}ms` }}
              />
            </div>
          ))}
        </div>
      </div>
      {labels && (
        <div className="mt-2 flex justify-between text-[11px] font-medium text-ink/45">
          {labels.map((l) => <span key={l}>{l}</span>)}
        </div>
      )}
    </div>
  );
}

/** Decorative Wi-Fi signal arcs radiating from a corner dot (hero motif,
 *  shared by the landing hero and every page hero). */
export function SignalArcs({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" aria-hidden className={className} fill="none">
      {[18, 36, 54, 72, 90, 108].map((r, i) => (
        <circle key={r} cx="120" cy="0" r={r} stroke="currentColor" strokeWidth="7"
          opacity={1 - r / 140} className="hd-arc" style={{ animationDelay: `${i * 0.28}s` }} />
      ))}
      <circle cx="120" cy="0" r="6" fill="currentColor" />
    </svg>
  );
}

/** Compact hero header used on every inner page — same dark, glowing,
 *  signal-arc treatment as the landing hero so the site reads as one
 *  design. Mobile-first: icon chip, eyebrow, title, optional subtitle. */
export function PageHead({ eyebrow, title, subtitle, icon: Icon, right }:
  { eyebrow: string; title: string; subtitle?: string; icon?: LucideIcon; right?: ReactNode }) {
  return (
    <div className="hd-fade-up relative overflow-hidden rounded-[1.75rem] bg-coal p-5 text-white shadow-card"
      style={{ backgroundImage: "radial-gradient(120% 160% at 100% 0%, rgba(34,197,94,.38) 0%, rgba(34,197,94,0) 55%), linear-gradient(150deg,#232833 0%,#171a21 60%)" }}>
      <SignalArcs className="pointer-events-none absolute -right-7 -top-7 h-32 w-32 text-emerald-300/25" />
      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          {Icon && (
            <span aria-hidden className="mb-3 grid h-10 w-10 place-items-center rounded-2xl bg-white/10 text-emerald-300 ring-1 ring-white/15">
              <Icon size={19} className="hd-bob" />
            </span>
          )}
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-emerald-300/90">{eyebrow}</p>
          <h1 className="mt-1 text-[27px] font-extrabold leading-[1.15] tracking-tight">{title}</h1>
          {subtitle && <p className="mt-1.5 max-w-[42ch] text-sm leading-relaxed text-white/65">{subtitle}</p>}
        </div>
        {right && <div className="shrink-0">{right}</div>}
      </div>
    </div>
  );
}
