import { Store } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ProductCard } from "@/components/buyer/product-card";
import { toProductViews } from "@/components/buyer/product-view";
import { BuyerHome } from "@/components/dashboard/buyer-home";
import { ListSection } from "@/components/dashboard/list-section";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { track } from "@/server/analytics/track";
import { requireBuyer } from "@/server/auth/guards";
import { listConnectedSuppliers, listTopOrderedProducts } from "@/server/domain/buyer/catalog";
import { lastOrderDates, listBuyerOrders, listOpenBuyerOrders } from "@/server/domain/orders/queries";
import { listRegularOrders } from "@/server/domain/orders/regular";
import { voiceOrderEnabled } from "@/server/voice/config";

export default async function BuyerDashboardPage() {
  const t = await getTranslations("buyer");
  return (
    <>
      {/* The company name is in the header and the open tab says "Home", so the page has no title of its own; screen readers still get one. */}
      <h1 className="sr-only">{t("dashboardTitle")}</h1>
      <Dashboard />
    </>
  );
}

async function Dashboard() {
  const ctx = await requireBuyer();
  track({ name: "home_view", userId: ctx.userId, orgId: ctx.orgId });
  const t = await getTranslations("buyer");
  const td = await getTranslations("buyer.dashboard");
  const [suppliers, recent, open, top, regular, lastOrders] = await Promise.all([
    listConnectedSuppliers(ctx),
    listBuyerOrders(ctx, 1, 5),
    listOpenBuyerOrders(ctx),
    listTopOrderedProducts(ctx, 10),
    listRegularOrders(ctx),
    lastOrderDates(ctx),
  ]);
  if (suppliers.length === 0 && recent.items.length === 0) {
    return (
      <EmptyState
        icon={Store}
        title={t("emptyTitle")}
        body={t("emptyBody")}
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <Button asChild>
              <Link href="/buyer/suppliers">{t("emptyFind")}</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/buyer/suppliers/invite">{t("emptyInvite")}</Link>
            </Button>
          </div>
        }
      />
    );
  }
  const topViews = await Promise.all(
    top.map(async (entry) => {
      const [view] = await toProductViews([entry.product], entry.supplier, new Map([[entry.product.id, entry.cartQtyMilli]]));
      return { view, entry };
    }),
  );
  const topSection =
    topViews.length > 0 ? (
      <ListSection id="top-products" title={td("topTitle")}>
        {topViews.map(({ view, entry }) => (
          <ProductCard key={view.id} product={view} layout="row" caption={suppliers.length > 1 ? entry.supplier.name : undefined} />
        ))}
      </ListSection>
    ) : null;
  const voiceOn = voiceOrderEnabled() && ctx.orgStatus === "active" && voiceSuppliers(suppliers) !== undefined;
  // "The usual" for the two suppliers this buyer ordered from most recently. The label follows the page language; the command that is
  // sent to the assistant is always Georgian, which is what it listens for.
  const tv = await getTranslations("buyer.voice");
  const tvKa = await getTranslations({ locale: "ka", namespace: "buyer.voice" });
  const voiceChips = voiceOn
    ? suppliers
        .filter((s) => s.productCount > 0 && lastOrders.has(s.id))
        .sort((a, b) => (lastOrders.get(b.id)?.getTime() ?? 0) - (lastOrders.get(a.id)?.getTime() ?? 0))
        .slice(0, 2)
        .map((s) => ({ label: tv("usualChip", { name: s.name }), command: tvKa("usualChip", { name: s.name }) }))
    : [];
  return (
    <BuyerHome
      suppliers={suppliers}
      recent={recent.items}
      open={open}
      regular={regular}
      lastOrders={Object.fromEntries(lastOrders)}
      topSection={topSection}
      now={new Date()}
      voiceSuppliers={voiceOn ? voiceSuppliers(suppliers) : undefined}
      voiceChips={voiceChips}
    />
  );
}

/** The suppliers voice ordering covers: the connected ones with something the buyer may order. */
function voiceSuppliers(suppliers: { name: string; productCount: number }[]) {
  const list = suppliers.filter((s) => s.productCount > 0).map((s) => ({ name: s.name, count: s.productCount }));
  return list.length > 0 ? list : undefined;
}
