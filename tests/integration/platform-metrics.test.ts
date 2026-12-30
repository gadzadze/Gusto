import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { getDb } from "@/server/db/client";
import { addresses, auditLogs, orders, usageEvents } from "@/server/db/schema";
import { pruneUsageEvents, recordEvent } from "@/server/analytics/track";
import type { AdminCtx } from "@/server/domain/context";
import { NotFoundError } from "@/server/domain/errors";
import { exportMetrics, getPlatformMetrics } from "@/server/domain/metrics/platform";
import { getCart, setCartQuantity } from "@/server/domain/orders/cart";
import { submitOrder } from "@/server/domain/orders/submit";
import { confirmOrder } from "@/server/domain/orders/transitions";
import { connectBuyer, createAdmin, createBuyer, createSupplier, createTestCategory, createTestProduct } from "./helpers";

let admin: AdminCtx;
beforeAll(async () => {
  admin = await createAdmin();
});

describe("platform metrics", () => {
  it("counts orders, the path to them, searches and each business", async () => {
    const category = (await createTestCategory(admin)).id;
    const supplier = await createSupplier();
    const buyer = await createBuyer();
    await connectBuyer(supplier, buyer);
    const product = await createTestProduct(supplier, category, { name: "[TEST] Metrics product", basePrice: "10" });
    const before = await getPlatformMetrics(admin, 30, new Date(Date.now() + 1000));

    const seen = { userId: buyer.userId, orgId: buyer.orgId, supplierOrgId: supplier.orgId };
    const term = `missing ${randomUUID().slice(0, 8)}`;
    await recordEvent({ ...seen, name: "catalog_view" });
    await recordEvent({ ...seen, name: "cart_add" });
    await recordEvent({ ...seen, name: "cart_add" });
    await recordEvent({ ...seen, name: "search", term: `  ${term.toUpperCase()} `, results: 0 });

    const rows = await getDb().select().from(usageEvents).where(eq(usageEvents.organizationId, buyer.orgId));
    // The second "cart_add" within half an hour was not written again.
    expect(rows.filter((r) => r.name === "cart_add")).toHaveLength(1);

    await setCartQuantity(buyer, supplier.orgId, product, 2000);
    const cart = await getCart(buyer, supplier.orgId);
    const [address] = await getDb().select({ id: addresses.id }).from(addresses).where(eq(addresses.organizationId, buyer.orgId));
    const submitted = await submitOrder(buyer, supplier.orgId, {
      idempotencyKey: randomUUID(),
      expected: cart.lines.map((l) => ({ productId: l.productId, qtyMilli: l.qtyMilli, unitPriceMinor: l.unitPriceMinor })),
      addressId: address.id,
    });
    if (submitted.status !== "created") throw new Error("order not created");
    await confirmOrder(supplier, submitted.orderId, []);

    const m = await getPlatformMetrics(admin, 30, new Date(Date.now() + 1000));
    expect(m.byStatus.confirmed - before.byStatus.confirmed).toBe(1);
    expect(m.weekly.at(-1)!.orders - before.weekly.at(-1)!.orders).toBe(1);
    expect(m.medianAnswerHours).not.toBeNull();
    expect(m.funnel.viewed - before.funnel.viewed).toBe(1);
    expect(m.funnel.added - before.funnel.added).toBe(1);
    expect(m.funnel.sent - before.funnel.sent).toBe(1);
    expect(m.searches.empty - before.searches.empty).toBe(1);
    expect(m.searches.emptyTerms).toContainEqual({ term, n: 1 });

    const row = m.businesses.find((b) => b.id === buyer.orgId)!;
    expect(row.orders).toBe(1);
    expect(row.activeDays).toBe(1);
    expect(row.lastSeen).not.toBeNull();
    expect(row.quiet).toBe(false);
    expect(m.businesses.find((b) => b.id === supplier.orgId)!.setup).toMatchObject({ products: 1, customers: 1 });

    for (const set of ["businesses", "orders", "events"] as const) {
      const csv = await exportMetrics(admin, set, 30, new Date(Date.now() + 1000));
      expect(csv.split("\r\n").length).toBeGreaterThan(2);
      // No product names leave through an export: admins do not see catalogs.
      expect(csv).not.toContain("Metrics product");
    }
    const logged = await getDb()
      .select()
      .from(auditLogs)
      .where(and(eq(auditLogs.action, "metrics.exported"), eq(auditLogs.actorUserId, admin.userId)));
    expect(logged).toHaveLength(3);
    const [sent] = await getDb().select({ id: orders.id }).from(orders).where(eq(orders.id, submitted.orderId));
    expect(sent).toBeDefined();
  });

  it("is for platform admins only", async () => {
    const notAdmin = { ...admin, isPlatformAdmin: false } as unknown as AdminCtx;
    await expect(getPlatformMetrics(notAdmin, 30)).rejects.toThrow(NotFoundError);
    await expect(exportMetrics(notAdmin, "orders", 30)).rejects.toThrow(NotFoundError);
  });

  it("deletes records past the retention, and recording never throws", async () => {
    await getDb().insert(usageEvents).values({ name: "sign_in", createdAt: new Date(Date.now() - 181 * 86_400_000) });
    expect(await pruneUsageEvents()).toBeGreaterThanOrEqual(1);
    await expect(recordEvent({ name: "sign_in", userId: randomUUID() })).resolves.toBeUndefined();
  });
});
