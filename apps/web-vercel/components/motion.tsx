"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { LoaderCircle } from "lucide-react";

/** Scroll-into-view entrance (IntersectionObserver; instant if unsupported
 *  or reduced motion). `delay` staggers siblings. */
export function Reveal({ children, delay = 0, className = "" }: { children: ReactNode; delay?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined" ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setShown(true); return; }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { setShown(true); io.disconnect(); }
    }, { threshold: 0.12, rootMargin: "0px 0px -24px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className={`hd-reveal ${shown ? "hd-in" : ""} ${className}`}
      style={{ transitionDelay: `${delay}ms` }}>{children}</div>
  );
}

/** Animated number count-up (Indian digit grouping), respects reduced motion. */
export function CountUp({ value, prefix = "", suffix = "", className = "" }:
  { value: number; prefix?: string; suffix?: string; className?: string }) {
  const [display, setDisplay] = useState(0);
  const ref = useRef<HTMLSpanElement>(null);
  const started = useRef(false);
  useEffect(() => {
    const el = ref.current;
    const run = () => {
      if (started.current) return; started.current = true;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setDisplay(value); return; }
      const t0 = performance.now(), dur = 1100;
      const tick = (now: number) => {
        const p = Math.min(1, (now - t0) / dur);
        setDisplay(Math.round(value * (1 - Math.pow(1 - p, 3))));
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    };
    if (!el || typeof IntersectionObserver === "undefined") { run(); return; }
    const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { run(); io.disconnect(); } }, { threshold: 0.3 });
    io.observe(el);
    return () => io.disconnect();
  }, [value]);
  return <span ref={ref} className={className}>{prefix}{display.toLocaleString("en-IN")}{suffix}</span>;
}

export function Spinner({ size = 16 }: { size?: number }) {
  return <LoaderCircle size={size} aria-hidden className="hd-spin shrink-0" />;
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden className={`hd-skeleton rounded-3xl ${className}`} />;
}
