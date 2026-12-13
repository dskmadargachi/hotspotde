import { getSql } from "@/lib/server";
import { readPlatformConfig } from "@/lib/platform";
export const runtime = "nodejs"; export const dynamic = "force-dynamic";

/** Public: announcement banner + maintenance flag set by admin. */
export async function GET() {
  const sql = getSql();
  if (!sql) return Response.json({ maintenance: false, announcement: "" });
  try {
    const { settings, packs } = await readPlatformConfig(sql);
    return Response.json({ maintenance: settings.maintenance, announcement: settings.announcement, packs }, { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=120" } });
  } catch (e) {
    console.error("platform status", e);
    return Response.json({ maintenance: false, announcement: "" });
  }
}
