"use client";
import { useCallback, useEffect, useState } from "react";
import { useRole } from "@/components/RoleProvider";

export const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL || "https://hotspotde-api.rajesh-b8a.workers.dev").replace(/\/$/, "");

export type GuestPackSession = {
  packId: string;
  packLabel: string;
  amountInr: number;
  status: string; // active | expired | pending | revoked
  startedAt: string | null;
  expiresAt: string | null;
  secondsRemaining: number;
  durationSec: number | null;
  downloadKbps: number | null;
  dataLimitBytes: number | null;
  bytesLeft: number | null;
  bytesUsed: number;
  location: string | null;
  paid: boolean;
  createdAt: string;
};

export type GuestSummary = {
  current: GuestPackSession | null;
  recent: GuestPackSession[];
  last14: { date: string; sessions: number; bytesUsed: number }[];
  totals30: { sessions: number; bytesUsed: number; spentInr: number; minutes: number };
};

type State =
  | { kind: "logged-out" }
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "ready"; summary: GuestSummary };

/** Real data for the logged-in guest from the worker; never fake figures.
 *  Logged-out visitors get kind "logged-out". */
export function useGuestSummary(): { state: State; retry: () => void } {
  const { guestSession, setGuestSession } = useRole();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [nonce, setNonce] = useState(0);
  const retry = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    if (!guestSession) { setState({ kind: "logged-out" }); return; }
    let cancelled = false;
    setState({ kind: "loading" });
    fetch(`${API_BASE}/api/guest/summary`, {
      headers: { authorization: `Bearer ${guestSession.token}` }, signal: AbortSignal.timeout(10000),
    })
      .then(async (res) => {
        if (res.status === 401) { setGuestSession(null); throw new Error("401"); }
        if (!res.ok) throw new Error(String(res.status));
        return (await res.json()) as GuestSummary & { ok: boolean };
      })
      .then((summary) => { if (!cancelled) setState({ kind: "ready", summary }); })
      .catch(() => { if (!cancelled) setState({ kind: "error" }); });
    return () => { cancelled = true; };
  }, [guestSession, nonce, setGuestSession]);

  return { state, retry };
}

export function formatBytes(bytes: number): string {
  if (!bytes) return "0 MB";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${Math.round(bytes / (1024 * 1024))} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

export function formatTimeLeft(seconds: number): string {
  if (seconds <= 0) return "0 min";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (h >= 1) return m ? `${h} h ${m} min` : `${h} h`;
  return `${Math.max(1, m)} min`;
}

export function formatDateTime(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return d.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}
