"use client";
import { useEffect, useState } from "react";
import { Megaphone, Wrench } from "lucide-react";

/** Admin announcement / maintenance banner, shown portal-wide when set. */
export default function AnnouncementBanner() {
  const [s, setS] = useState<{ maintenance: boolean; announcement: string } | null>(null);
  useEffect(() => {
    fetch("/api/platform/status").then((r) => r.json()).then(setS).catch(() => {});
  }, []);
  if (!s || (!s.maintenance && !s.announcement)) return null;
  return (
    <div role="status" className={`mt-3 flex items-start gap-2.5 rounded-2xl px-4 py-3 text-sm font-medium ${
      s.maintenance ? "bg-amber-500/15 text-amber-800" : "bg-accent/10 text-ink"}`}>
      {s.maintenance
        ? <Wrench size={16} aria-hidden className="mt-0.5 shrink-0" />
        : <Megaphone size={16} aria-hidden className="mt-0.5 shrink-0" />}
      <span>{s.announcement || "Maintenance in progress — some features may not work for a short time."}</span>
    </div>
  );
}
