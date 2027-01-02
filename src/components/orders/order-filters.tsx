import { Search } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { cn } from "@/lib/utils";
import { ORDER_FILTERS, type OrderFilter } from "@/server/domain/orders/queries";

/**
 * Above an order list: a search field (order number, the other company's name or a product on the order) and one row of status
 * chips with their counts, as filters. Plain links and a plain GET form, so it works without scripts and a filtered list can be
 * bookmarked. The chips scroll sideways on a phone instead of wrapping.
 */
export async function OrderFilters({
  basePath,
  filter,
  q,
  counts,
  brandAll = false,
}: {
  basePath: string;
  filter: OrderFilter;
  q: string;
  counts: Record<OrderFilter, number>;
  brandAll?: boolean;
}) {
  const t = await getTranslations("orders");
  const ts = await getTranslations("orderStatus");
  const href = (key: OrderFilter) => {
    const params = new URLSearchParams();
    if (key !== "all") params.set("status", key);
    if (q) params.set("q", q);
    if (brandAll) params.set("brand", "all");
    const query = params.toString();
    return query ? `${basePath}?${query}` : basePath;
  };
  const label = (key: OrderFilter) => (key === "all" ? t("list.filters.all") : key === "waiting" ? ts("pending") : key === "closed" ? t("list.filters.closed") : ts(key));
  return (
    <div className="space-y-3">
      <form action={basePath} role="search" className="relative">
        {filter !== "all" ? <input type="hidden" name="status" value={filter} /> : null}
        {brandAll ? <input type="hidden" name="brand" value="all" /> : null}
        <button type="submit" aria-label={t("list.search")} className="absolute left-1 top-1/2 grid size-11 -translate-y-1/2 place-items-center text-muted-foreground">
          <Search aria-hidden className="size-5" />
        </button>
        <input
          type="search"
          name="q"
          defaultValue={q}
          maxLength={80}
          autoComplete="off"
          aria-label={t("list.search")}
          placeholder={t("list.searchPlaceholder")}
          className="min-h-12 w-full rounded-full border border-input bg-card dark:bg-transparent pl-12 pr-4 text-base outline-none placeholder:text-muted-foreground focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/30 sm:text-sm"
        />
      </form>
      <nav className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" aria-label={t("list.filters.label")}>
        {(Object.keys(ORDER_FILTERS) as OrderFilter[]).map((key) => (
          <Link
            key={key}
            href={href(key)}
            aria-current={filter === key ? "page" : undefined}
            className={cn(
              "inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full px-3.5 text-sm md:min-h-9",
              filter === key ? "bg-brand-soft font-medium text-brand" : "bg-[var(--tonal)] text-foreground hover:bg-muted",
            )}
          >
            {label(key)}
            <span className="tabular-nums text-muted-foreground">{counts[key]}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}
