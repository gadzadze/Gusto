import { parsePeriod } from "@/lib/analytics/stats";
import { requireAdmin } from "@/server/auth/guards";
import { EXPORT_SETS, exportMetrics } from "@/server/domain/metrics/platform";

/** `?set=businesses|orders|events&days=30`: that table as a CSV download. Platform admins only, and logged. */
export async function GET(request: Request): Promise<Response> {
  const ctx = await requireAdmin();
  const params = new URL(request.url).searchParams;
  const set = EXPORT_SETS.find((s) => s === params.get("set"));
  if (!set) return new Response("Not found", { status: 404 });
  const days = parsePeriod(params.get("days"));
  const csv = await exportMetrics(ctx, set, days);
  // The byte order mark makes Excel read Georgian names correctly.
  return new Response(`\uFEFF${csv}`, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="202-${set}-${days}d-${new Date().toISOString().slice(0, 10)}.csv"`,
      "cache-control": "no-store",
    },
  });
}
