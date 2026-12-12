import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { ReactNode } from "react";

export function Eyebrow({ children, dark = false }: { children: ReactNode; dark?: boolean }) {
  return <p className={`text-[11px] font-bold uppercase tracking-[0.14em] ${dark ? "text-white/50" : "text-ink/45"}`}>{children}</p>;
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-3xl bg-white p-5 shadow-card ${className}`}>{children}</section>;
}

export function DarkCard({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-3xl bg-coal p-5 text-white shadow-card ${className}`}>{children}</section>;
}

export function DemoBadge({ label = "Demo" }: { label?: string }) {
  return <span className="inline-flex items-center rounded-full bg-marigold-400/25 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-marigold-500">{label}</span>;
}

const pillCls = "group flex w-full items-center justify-between gap-3 rounded-full bg-coal py-2 pl-5 pr-2 text-left text-sm font-semibold text-white transition hover:bg-black disabled:opacity-50";
function ArrowCircle({ light = false }: { light?: boolean }) {
  return (
    <span aria-hidden className={`grid h-9 w-9 shrink-0 place-items-center rounded-full transition group-hover:translate-x-0.5 ${light ? "bg-coal text-white" : "bg-white text-coal"}`}>
      <ArrowRight size={17} strokeWidth={2.4} />
    </span>
  );
}
export function PillLink({ href, children, className = "", light = false }: { href: string; children: ReactNode; className?: string; light?: boolean }) {
  return <Link href={href} className={`${pillCls} ${light ? "!bg-white !text-coal" : ""} ${className}`}><span>{children}</span><ArrowCircle light={light} /></Link>;
}
export function PillButton({ children, disabled, type = "submit", onClick, className = "" }: {
  children: ReactNode; disabled?: boolean; type?: "submit" | "button"; onClick?: () => void; className?: string;
}) {
  return <button type={type} disabled={disabled} onClick={onClick} className={`${pillCls} ${className}`}><span>{children}</span><ArrowCircle /></button>;
}

export function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-3xl bg-white p-4 shadow-soft">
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
        <circle cx="42" cy="42" r={r} fill="none" stroke={dark ? "#fff" : "#171a21"} strokeWidth="7" strokeLinecap="round"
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
          <polyline points={points} fill="none" stroke={dark ? "rgba(255,255,255,0.55)" : "rgba(23,26,33,0.45)"} strokeWidth="0.7" vectorEffect="non-scaling-stroke" />
        </svg>
        <div className="absolute inset-0 flex items-end gap-[3px]" role="img" aria-label={`Bar chart, latest value ${values[values.length - 1]}`}>
          {values.map((v, i) => (
            <div key={i} className="flex flex-1 items-end justify-center">
              <div
                className={`w-full max-w-[14px] rounded-t-md ${highlightLast && i === values.length - 1 ? "bg-accent" : dark ? "bg-white/85" : "bg-coal"}`}
                style={{ height: `${Math.max(6, (v / max) * 100)}%` }}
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

export function PageHead({ eyebrow, title, right }: { eyebrow: string; title: string; right?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 pt-2">
      <div><Eyebrow>{eyebrow}</Eyebrow><h1 className="mt-1 text-[32px] font-bold leading-tight tracking-tight">{title}</h1></div>
      {right}
    </div>
  );
}
