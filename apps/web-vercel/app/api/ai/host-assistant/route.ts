import { z } from "zod";
import { jsonError, supabaseConfigured, verifySupabaseUser } from "@/lib/server";
export const runtime = "nodejs"; export const dynamic = "force-dynamic";
const Body = z.object({
  message: z.string().min(1).max(2000), context: z.string().max(2000).optional(),
  history: z.array(z.object({ role: z.enum(["user","assistant"]), text: z.string().max(2000) })).max(12).optional(),
});
const SYSTEM = `You are the Hotspot De Host Assistant for Indian community Wi-Fi hosts.
Reply in the user's language: Hinglish (Hindi in Roman script) if they write Hinglish/Hindi, else simple English. Keep answers short, warm and practical.
Facts: hosts earn 50% of every guest pack (data packs at 30 Mbps: free 10-min trial, 1 GB ₹5, 2 GB ₹10, 3 GB ₹15, 10 GB ₹45 with 10% off; 1-3 GB valid 24 hours, 10 GB valid 7 days); payouts are monthly to the host's UPI with an email receipt from payouts@hotspotde.in; guests log in via WhatsApp OTP and are isolated from the host's home network; guest identities are anonymised.
Troubleshooting: router offline -> check power/broadband, restart router, wait 2 minutes; no guests -> check Sharing is ON, operating hours, and that the "Hotspot De" SSID is visible; slow home internet -> lower the guest speed limit in the dashboard.
Never invent earnings figures beyond the provided context. Never ask for passwords, OTPs or UPI PINs. If unsure, say so and suggest support@hotspotde.in.`;
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError("Invalid message", 422);
  // Host-only: an open endpoint would let anyone burn the Gemini quota.
  if (supabaseConfigured() && !(await verifySupabaseUser(req))) {
    return jsonError("Pehle host login karein, phir assistant se poochhein.", 401);
  }
  const key = process.env.GEMINI_API_KEY;
  if (!key) return Response.json({ reply: "AI assistant abhi configure nahi hai (GEMINI_API_KEY missing). Tab tak: earnings dashboard par dikhti hain, payout har mahine UPI par aata hai. Madad ke liye support@hotspotde.in par likhein.", demo: true });
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const contents = [
    ...(parsed.data.history ?? []).map((h) => ({ role: h.role === "assistant" ? "model" : "user", parts: [{ text: h.text }] })),
    { role: "user", parts: [{ text: (parsed.data.context ? `[Host context: ${parsed.data.context}]\n` : "") + parsed.data.message }] },
  ];
  try {
    // Key stays server-side; sent via header, never to the browser.
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: SYSTEM }] }, contents,
        generationConfig: { temperature: 0.6, maxOutputTokens: 600 } }),
    });
    if (!res.ok) { console.error("gemini", res.status); return jsonError("AI assistant is unavailable right now", 502); }
    const data = await res.json();
    const reply = data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("").trim();
    return Response.json({ reply: reply || "Sorry, jawab nahi ban paaya. Dobara try karein." });
  } catch (e) { console.error("gemini", e); return jsonError("AI assistant is unavailable right now", 502); }
}
