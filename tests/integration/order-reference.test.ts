import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { getDb } from "@/server/db/client";
import { addresses, orders } from "@/server/db/schema";
import { getCart, setCartQuantity } from "@/server/domain/orders/cart";
import { submitOrder } from "@/server/domain/orders/submit";
import { connectBuyer, createAdmin, createBuyer, createSupplier, createTestCategory, createTestProduct } from "./helpers";

let categoryId: string;
beforeAll(async () => {
  categoryId = (await createTestCategory(await createAdmin())).id;
});

describe("order reference", () => {
  it("is set when the order is placed (day on the supplier's calendar, then the counter) and cannot change", async () => {
    const supplier = await createSupplier();
    const buyer = await createBuyer();
    await connectBuyer(supplier, buyer);
    const product = await createTestProduct(supplier, categoryId, { name: `[TEST] ref ${randomUUID().slice(0, 6)}`, basePrice: "10" });
    await setCartQuantity(buyer, supplier.orgId, product, 1000);
    const cart = await getCart(buyer, supplier.orgId);
    const [address] = await getDb().select({ id: addresses.id }).from(addresses).where(eq(addresses.organizationId, buyer.orgId));
    const placed = await submitOrder(buyer, supplier.orgId, {
      idempotencyKey: randomUUID(),
      expected: cart.lines.map((l) => ({ productId: l.productId, qtyMilli: l.qtyMilli, unitPriceMinor: l.unitPriceMinor })),
      addressId: address.id,
    });
    if (placed.status === "changed") throw new Error("unexpected change");
    const db = getDb();
    const [row] = await db.select({ reference: orders.reference, number: orders.number }).from(orders).where(eq(orders.id, placed.orderId));
    expect(row.reference).toMatch(/^\d{6}-\d{4,}$/);
    expect(row.reference.endsWith(`-${String(row.number).padStart(4, "0")}`)).toBe(true);
    await expect(db.update(orders).set({ reference: "000000-0000" }).where(eq(orders.id, placed.orderId))).rejects.toThrow();
    // Other changes to the order still work.
    await db.update(orders).set({ note: "x" }).where(eq(orders.id, placed.orderId));
    expect(await db.execute(sql`select 1`)).toBeTruthy();
  });
});
