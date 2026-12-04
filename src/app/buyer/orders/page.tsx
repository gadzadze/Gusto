import { ClipboardList, SearchX } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Pagination } from "@/components/app-shell/pagination";
import { PageHeader } from "@/components/app-shell/page-header";
import { OrderFilters } from "@/components/orders/order-filters";
import { OrderList } from "@/components/orders/order-list";
import { EmptyState } from "@/components/ui/empty-state";
import { requireBuyer } from "@/server/auth/guards";
import { countOrdersByFilter, listOrders, ORDER_FILTERS, type OrderFilter } from "@/server/domain/orders/queries";
import { getOrgClock } from "@/server/domain/orders/today";

export default async function BuyerOrdersPage({ searchParams }: PageProps<"/buyer/orders">) {
  const t = await getTranslations("orders");
  return (
    <>
      <PageHeader title={t("title")} />
      <Orders searchParams={searchParams} />
    </>
  );
}

async function Orders({ searchParams }: Pick<PageProps<"/buyer/orders">, "searchParams">) {
  const ctx = await requireBuyer();
  const t = await getTranslations("orders");
  const params = await searchParams;
  const filter: OrderFilter = typeof params.status === "string" && params.status in ORDER_FILTERS ? (params.status as OrderFilter) : "all";
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 80) : "";
  const page = Number.parseInt(typeof params.page === "string" ? params.page : "1", 10) || 1;
  const [list, counts, clock] = await Promise.all([listOrders(ctx, { filter, q, page }), countOrdersByFilter(ctx), getOrgClock(ctx)]);
  if (counts.all === 0) return <EmptyState icon={ClipboardList} title={t("emptyTitle")} body={t("emptyBuyer")} />;
  return (
    <div className="space-y-5">
      <OrderFilters basePath="/buyer/orders" filter={filter} q={q} counts={counts} />
      {list.items.length === 0 ? (
        <EmptyState icon={SearchX} title={t("list.noMatches")} />
      ) : (
        <>
          <OrderList orders={list.items} viewer="buyer" timezone={clock.timezone} today={clock.today} pinWaiting={filter === "all" && !q} />
          <Pagination basePath="/buyer/orders" params={{ status: filter === "all" ? undefined : filter, q: q || undefined }} page={list.page} pageCount={list.pageCount} />
        </>
      )}
    </div>
  );
}
