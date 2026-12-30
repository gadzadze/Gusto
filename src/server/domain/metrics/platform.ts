import "server-only";
import { and, count, desc, eq, gte, lt, sql } from "drizzle-orm";
import { median, typicalGapDays, toCsv, type MetricPeriod } from "@/lib/analytics/stats";
import { USAGE_EVENTS, type UsageEventName } from "@/lib/analytics/events";
import { getDb } from "@/server/db/client";
import {
  notificationDeliveries,
  orderItems,
  orders,
  orderStatusHistory,
  organizations,
  priceLists,
  products,
  supplierCustomers,
  usageEvents,
  type OrderStatus,
} from "@/server/db/schema";
import { writeAudit } from "@/server/domain/audit";
import { assertAdmin, type AdminCtx } from "@/server/domain/context";

// What is happening on the platform, for the admin. Counts, times and order values only: no product names, prices or price
// lists (admins do not see catalogs). Definitions are printed next to the numbers on the page.

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const WEEKS = 8;
/** A business that has ordered (or been ordered from) before, but not for this long, is marked quiet. */
export const QUIET_DAYS = 14;
export const SLOW_ANSWER_HOURS = 4;

export type BusinessRow = {
  id: string;
  name: string;
  type: "buyer" | "supplier";
  status: string;
  lastSeen: Date | null;
  activeDays: number;
  orders: number;
  lastOrder: Date | null;
  gapDays: number | null;
  quiet: boolean;
  /** Suppliers only. */
  setup: { products: number; priceLists: number; customers: number; waiting: number } | null;
};

async function businessRows(since: Date, now: Date): Promise<BusinessRow[]> {
  const db = getDb();
  const [orgs, seen, placed, productCounts, listCounts, customerCounts] = await Promise.all([
    db
      .select({ id: organizations.id, name: organizations.name, type: organizations.type, status: organizations.status })
      .from(organizations),
    db
      .select({
        id: usageEvents.organizationId,
        last: sql<string | null>`max(${usageEvents.createdAt})`,
        days: sql<number>`count(distinct date_trunc('day', ${usageEvents.createdAt})) filter (where ${usageEvents.createdAt} >= ${since.toISOString()})::int`,
      })
      .from(usageEvents)
      .where(lt(usageEvents.createdAt, now))
      .groupBy(usageEvents.organizationId),
    db
      .select({ buyer: orders.buyerOrgId, supplier: orders.supplierOrgId, at: orders.createdAt })
      .from(orders)
      .where(lt(orders.createdAt, now)),
    db.select({ id: products.supplierOrgId, n: count() }).from(products).where(eq(products.isActive, true)).groupBy(products.supplierOrgId),
    db.select({ id: priceLists.supplierOrgId, n: count() }).from(priceLists).groupBy(priceLists.supplierOrgId),
    db
      .select({
        id: supplierCustomers.supplierOrgId,
        active: sql<number>`count(*) filter (where ${supplierCustomers.status} = 'active')::int`,
        waiting: sql<number>`count(*) filter (where ${supplierCustomers.status} = 'invited')::int`,
      })
      .from(supplierCustomers)
      .groupBy(supplierCustomers.supplierOrgId),
  ]);

  const dates = new Map<string, Date[]>();
  for (const o of placed) {
    for (const id of [o.buyer, o.supplier]) {
      const list = dates.get(id);
      if (list) list.push(o.at);
      else dates.set(id, [o.at]);
    }
  }
  const byId = <T extends { id: string | null }>(rows: T[]) => new Map(rows.map((r) => [r.id, r]));
  const seenBy = byId(seen);
  const productsBy = byId(productCounts);
  const listsBy = byId(listCounts);
  const customersBy = byId(customerCounts);

  return orgs
    .map((org): BusinessRow => {
      const all = dates.get(org.id) ?? [];
      const lastOrder = all.length ? new Date(Math.max(...all.map((d) => d.getTime()))) : null;
      const last = seenBy.get(org.id)?.last;
      return {
        ...org,
        lastSeen: last ? new Date(last) : null,
        activeDays: seenBy.get(org.id)?.days ?? 0,
        orders: all.filter((d) => d >= since).length,
        lastOrder,
        gapDays: typicalGapDays(all),
        quiet: lastOrder !== null && now.getTime() - lastOrder.getTime() > QUIET_DAYS * DAY_MS,
        setup:
          org.type === "supplier"
            ? {
                products: productsBy.get(org.id)?.n ?? 0,
                priceLists: listsBy.get(org.id)?.n ?? 0,
                customers: customersBy.get(org.id)?.active ?? 0,
                waiting: customersBy.get(org.id)?.waiting ?? 0,
              }
            : null,
      };
    })
    .sort((a, b) => (b.lastSeen?.getTime() ?? 0) - (a.lastSeen?.getTime() ?? 0) || a.name.localeCompare(b.name));
}

/**
 * Buyer-supplier-days that reached each step: looked at the catalog, added to the cart, opened checkout, sent an order.
 * Counting days rather than taps means ten presses on "+" count once.
 */
async function funnel(since: Date, now: Date) {
  const db = getDb();
  const step = (name: UsageEventName) =>
    db
      .select({
        n: sql<number>`count(distinct (${usageEvents.organizationId}, ${usageEvents.supplierOrgId}, date_trunc('day', ${usageEvents.createdAt})))::int`,
      })
      .from(usageEvents)
      .where(and(eq(usageEvents.name, name), gte(usageEvents.createdAt, since), lt(usageEvents.createdAt, now)));
  const [[viewed], [added], [checkout], [sent]] = await Promise.all([
    step("catalog_view"),
    step("cart_add"),
    step("checkout_view"),
    db
      .select({ n: sql<number>`count(distinct (${orders.buyerOrgId}, ${orders.supplierOrgId}, date_trunc('day', ${orders.createdAt})))::int` })
      .from(orders)
      .where(and(gte(orders.createdAt, since), lt(orders.createdAt, now))),
  ]);
  return { viewed: viewed.n, added: added.n, checkout: checkout.n, sent: sent.n };
}

export async function getPlatformMetrics(ctx: AdminCtx, days: MetricPeriod, now: Date = new Date()) {
  assertAdmin(ctx);
  const db = getDb();
  const since = new Date(now.getTime() - days * DAY_MS);
  const window = and(gte(orders.createdAt, since), lt(orders.createdAt, now));
  const usage = and(gte(usageEvents.createdAt, since), lt(usageEvents.createdAt, now));

  const [recent, statusRows, values, answers, waiting, changed, features, searches, emptyTerms, deliveries, businesses, steps] = await Promise.all([
    db
      .select({ at: orders.createdAt })
      .from(orders)
      .where(and(gte(orders.createdAt, new Date(now.getTime() - WEEKS * 7 * DAY_MS)), lt(orders.createdAt, now))),
    db.select({ status: orders.status, n: count() }).from(orders).where(window).groupBy(orders.status),
    db
      .select({ currency: orders.currency, total: sql<string>`sum(${orders.totalMinor})` })
      .from(orders)
      .where(and(window, sql`${orders.status} not in ('rejected', 'cancelled')`))
      .groupBy(orders.currency),
    // The supplier's first answer: the step out of "pending" by anyone but the buyer.
    db
      .select({ placed: orders.createdAt, answered: orderStatusHistory.createdAt })
      .from(orderStatusHistory)
      .innerJoin(orders, eq(orders.id, orderStatusHistory.orderId))
      .where(and(window, eq(orderStatusHistory.fromStatus, "pending"), sql`${orderStatusHistory.toStatus} in ('confirmed', 'rejected')`)),
    db
      .select({
        all: count(),
        slow: sql<number>`count(*) filter (where ${orders.createdAt} < ${new Date(now.getTime() - SLOW_ANSWER_HOURS * HOUR_MS).toISOString()})::int`,
      })
      .from(orders)
      .where(eq(orders.status, "pending")),
    db
      .select({ n: sql<number>`count(distinct ${orders.id})::int` })
      .from(orders)
      .innerJoin(orderItems, eq(orderItems.orderId, orders.id))
      .where(and(window, sql`${orderItems.confirmedQtyMilli} is not null and ${orderItems.confirmedQtyMilli} <> ${orderItems.orderedQtyMilli}`)),
    db
      .select({ name: usageEvents.name, n: count(), businesses: sql<number>`count(distinct ${usageEvents.organizationId})::int` })
      .from(usageEvents)
      .where(usage)
      .groupBy(usageEvents.name),
    db
      .select({ all: count(), empty: sql<number>`count(*) filter (where ${usageEvents.results} = 0)::int` })
      .from(usageEvents)
      .where(and(usage, eq(usageEvents.name, "search"))),
    db
      .select({ term: sql<string>`${usageEvents.term}`, n: count() })
      .from(usageEvents)
      .where(and(usage, eq(usageEvents.name, "search"), eq(usageEvents.results, 0), sql`${usageEvents.term} is not null`))
      .groupBy(usageEvents.term)
      .orderBy(desc(count()), usageEvents.term)
      .limit(15),
    db
      .select({ channel: notificationDeliveries.channel, status: notificationDeliveries.status, n: count() })
      .from(notificationDeliveries)
      .where(and(gte(notificationDeliveries.createdAt, since), lt(notificationDeliveries.createdAt, now)))
      .groupBy(notificationDeliveries.channel, notificationDeliveries.status),
    businessRows(since, now),
    funnel(since, now),
  ]);

  // Rolling 7-day weeks ending now, oldest first.
  const weekly = Array.from({ length: WEEKS }, (_, i) => {
    const to = now.getTime() - (WEEKS - 1 - i) * 7 * DAY_MS;
    const from = to - 7 * DAY_MS;
    return { from: new Date(from), orders: recent.filter((o) => o.at.getTime() >= from && o.at.getTime() < to).length };
  });
  const byStatus: Record<OrderStatus, number> = { pending: 0, confirmed: 0, delivered: 0, rejected: 0, cancelled: 0 };
  for (const r of statusRows) byStatus[r.status] = r.n;

  return {
    days,
    weekly,
    byStatus,
    orderValue: values.map((v) => ({ currency: v.currency, totalMinor: Number(v.total) })),
    medianAnswerHours: median(answers.map((a) => (a.answered.getTime() - a.placed.getTime()) / HOUR_MS)),
    waiting: waiting[0],
    changedOrders: changed[0].n,
    funnel: steps,
    searches: { all: searches[0].all, empty: searches[0].empty, emptyTerms },
    features: USAGE_EVENTS.map((name) => {
      const row = features.find((f) => f.name === name);
      return { name, events: row?.n ?? 0, businesses: row?.businesses ?? 0 };
    }),
    deliveries,
    businesses,
  };
}

export type PlatformMetrics = Awaited<ReturnType<typeof getPlatformMetrics>>;

export const EXPORT_SETS = ["businesses", "orders", "events"] as const;
export type ExportSet = (typeof EXPORT_SETS)[number];

const iso = (d: Date | null) => (d ? d.toISOString() : null);
const EXPORT_LIMIT = 20_000;

/** One table as CSV. Every export is written to the audit log. Times are UTC. */
export async function exportMetrics(ctx: AdminCtx, set: ExportSet, days: MetricPeriod, now: Date = new Date()): Promise<string> {
  assertAdmin(ctx);
  const db = getDb();
  const since = new Date(now.getTime() - days * DAY_MS);
  await writeAudit(db, { actorUserId: ctx.userId, action: "metrics.exported", targetType: "metrics", targetId: set, data: { days } });

  if (set === "businesses") {
    const rows = await businessRows(since, now);
    return toCsv(
      ["name", "type", "status", "last_seen", "active_days", "orders", "last_order", "typical_gap_days", "quiet", "products", "price_lists", "customers", "invites_waiting"],
      rows.map((b) => [
        b.name,
        b.type,
        b.status,
        iso(b.lastSeen),
        b.activeDays,
        b.orders,
        iso(b.lastOrder),
        b.gapDays === null ? null : Math.round(b.gapDays * 10) / 10,
        b.quiet ? "yes" : "no",
        b.setup?.products ?? null,
        b.setup?.priceLists ?? null,
        b.setup?.customers ?? null,
        b.setup?.waiting ?? null,
      ]),
    );
  }

  if (set === "orders") {
    const rows = await db
      .select({
        reference: orders.reference,
        placed: orders.createdAt,
        buyer: orders.buyerName,
        supplier: orders.supplierName,
        status: orders.status,
        total: orders.totalMinor,
        currency: orders.currency,
        lines: sql<number>`(select count(*) from order_items where order_items.order_id = "orders"."id")::int`,
      })
      .from(orders)
      .where(and(gte(orders.createdAt, since), lt(orders.createdAt, now)))
      .orderBy(desc(orders.createdAt))
      .limit(EXPORT_LIMIT);
    return toCsv(
      ["order", "placed_at", "buyer", "supplier", "status", "total", "currency", "lines"],
      rows.map((o) => [o.reference, iso(o.placed), o.buyer, o.supplier, o.status, (Number(o.total) / 100).toFixed(2), o.currency, o.lines]),
    );
  }

  const rows = await db
    .select({
      at: usageEvents.createdAt,
      name: usageEvents.name,
      business: organizations.name,
      supplier: sql<string | null>`(select s.name from organizations s where s.id = ${usageEvents.supplierOrgId})`,
      term: usageEvents.term,
      results: usageEvents.results,
    })
    .from(usageEvents)
    .leftJoin(organizations, eq(organizations.id, usageEvents.organizationId))
    .where(and(gte(usageEvents.createdAt, since), lt(usageEvents.createdAt, now)))
    .orderBy(desc(usageEvents.createdAt))
    .limit(EXPORT_LIMIT);
  return toCsv(
    ["at", "event", "business", "supplier", "search_term", "results"],
    rows.map((e) => [iso(e.at), e.name, e.business, e.supplier, e.term, e.results]),
  );
}
