import { PageSlide } from "@/components/motion/page-slide";
import { ClipboardList, SearchX, Truck } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Pagination } from "@/components/app-shell/pagination";
import { PageHeader } from "@/components/app-shell/page-header";
import { LiveOrders } from "@/components/orders/live-orders";
import { OrderList } from "@/components/orders/order-list";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { requireSupplier } from "@/server/auth/guards";
import { BrandScope } from "@/components/orders/brand-scope";
import { OrderFilters } from "@/components/orders/order-filters";
import { getOrgClock, getPendingPulse } from "@/server/domain/orders/today";
import { listMyBrands } from "@/server/domain/suppliers/brands";
import { countOrdersByFilter, listOrders, ORDER_FILTERS, type OrderFilter } from "@/server/domain/orders/queries";

export default async function SupplierOrdersPage({ searchParams }: PageProps<"/supplier/orders">) {
  const t = await getTranslations("orders");
  return (
    <PageSlide>
      <PageHeader title={t("title")} />
      <Inbox searchParams={searchParams} />
    </PageSlide>
  );
}

async function Inbox({ searchParams }: Pick<PageProps<"/supplier/orders">, "searchParams">) {
  const ctx = await requireSupplier();
  const t = await getTranslations("orders");
  const params = await searchParams;
  const filter: OrderFilter = typeof params.status === "string" && params.status in ORDER_FILTERS ? (params.status as OrderFilter) : "all";
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 80) : "";
  const page = Number.parseInt(typeof params.page === "string" ? params.page : "1", 10) || 1;
  const brands = await listMyBrands(ctx);
  const all = params.brand === "all" && brands.length > 1;
  const [list, counts, clock] = await Promise.all([listOrders(ctx, { filter, q, page, all }), countOrdersByFilter(ctx, all), getOrgClock(ctx)]);
  const pulse = await getPendingPulse(ctx);

  return (
    <div className="space-y-5">
      <LiveOrders signature={pulse.signature} pending={pulse.pending} />
      {brands.length > 1 ? <BrandScope all={all} thisHref="/supplier/orders" allHref="/supplier/orders?brand=all" /> : null}
      {counts.confirmed > 0 ? (
        <div className="flex justify-end">
          <Button asChild variant="outline">
            <Link href={all ? "/supplier/orders/pick?brand=all" : "/supplier/orders/pick"}>
              <Truck />
              {t("pick.button")}
            </Link>
          </Button>
        </div>
      ) : null}
      <OrderFilters basePath="/supplier/orders" filter={filter} q={q} counts={counts} brandAll={all} />
      {list.items.length === 0 ? (
        <EmptyState icon={counts.all === 0 ? ClipboardList : SearchX} title={counts.all === 0 ? t("emptyTitle") : t("list.noMatches")} body={counts.all === 0 ? t("emptySupplier") : undefined} />
      ) : (
        <>
          <OrderList orders={list.items} viewer="supplier" allBrands={all} timezone={clock.timezone} today={clock.today} pinWaiting={filter === "all" && !q} />
          <Pagination basePath="/supplier/orders" params={{ status: filter === "all" ? undefined : filter, q: q || undefined, brand: all ? "all" : undefined }} page={list.page} pageCount={list.pageCount} />
        </>
      )}
    </div>
  );
}
