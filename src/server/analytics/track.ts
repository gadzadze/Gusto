import "server-only";
import { and, eq, gte, isNull, lt } from "drizzle-orm";
import { after } from "next/server";
import { normalizeTerm, USAGE_REPEAT_MINUTES, USAGE_RETENTION_DAYS, type UsageEventName } from "@/lib/analytics/events";
import { getDb } from "@/server/db/client";
import { usageEvents } from "@/server/db/schema";

export type UsageEvent = {
  name: UsageEventName;
  userId?: string;
  orgId?: string;
  supplierOrgId?: string;
  term?: string;
  results?: number;
};

/** Writes one record, unless the same one was just written. Never throws: counting use must not break what the person was doing. */
export async function recordEvent(event: UsageEvent): Promise<void> {
  try {
    const term = event.term === undefined ? "" : normalizeTerm(event.term);
    const db = getDb();
    const same = <T extends string>(column: Parameters<typeof eq>[0], value: T | undefined) => (value ? eq(column, value) : isNull(column));
    const [repeat] = await db
      .select({ id: usageEvents.id })
      .from(usageEvents)
      .where(
        and(
          eq(usageEvents.name, event.name),
          gte(usageEvents.createdAt, new Date(Date.now() - USAGE_REPEAT_MINUTES * 60_000)),
          same(usageEvents.userId, event.userId),
          same(usageEvents.organizationId, event.orgId),
          same(usageEvents.supplierOrgId, event.supplierOrgId),
          same(usageEvents.term, term || undefined),
        ),
      )
      .limit(1);
    if (repeat) return;
    await db
      .insert(usageEvents)
      .values({
        name: event.name,
        userId: event.userId ?? null,
        organizationId: event.orgId ?? null,
        supplierOrgId: event.supplierOrgId ?? null,
        term: term || null,
        results: event.results ?? null,
      });
  } catch (error) {
    console.error("[usage] not recorded", { name: event.name, message: error instanceof Error ? error.message : String(error) });
  }
}

/** Records after the response has gone out, so no page or action waits for it. */
export function track(event: UsageEvent): void {
  try {
    after(() => recordEvent(event));
  } catch {
    void recordEvent(event);
  }
}

export async function pruneUsageEvents(now: Date = new Date()): Promise<number> {
  const before = new Date(now.getTime() - USAGE_RETENTION_DAYS * 24 * 60 * 60 * 1000);
  const rows = await getDb().delete(usageEvents).where(lt(usageEvents.createdAt, before)).returning({ id: usageEvents.id });
  return rows.length;
}
