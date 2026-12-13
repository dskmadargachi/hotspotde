import { getSql } from "@/lib/server";
import { readPlatformConfig } from "@/lib/platform";
export const runtime = "nodejs"; export const dynamic = "force-dynamic";

/** Public: announcement banner + maintenance flag set by admin. */
export async function GET() {
  const sql = getSql();
  if (!sql) return Response.json({ maintenance: false, announcement: "" });
  try {
    const { settings } = await readPlatformConfig(sql);
    return Response.json({ maintenance: settings.maintenance, announcement: settings.announcement });
  } catch (e) {
    console.error("platform status", e);
    return Response.json({ maintenance: false, announcement: "" });
  }
}
