import { ArrowLeft, PackageSearch, Phone, Search } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Pagination } from "@/components/app-shell/pagination";
import { PageHeader } from "@/components/app-shell/page-header";
import { PaymentTerms } from "@/components/buyer/payment-terms";
import { ProductCard } from "@/components/buyer/product-card";
import { toProductViews } from "@/components/buyer/product-view";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { formatPhone } from "@/lib/phone";
import { cn } from "@/lib/utils";
import { track } from "@/server/analytics/track";
import { requireBuyer } from "@/server/auth/guards";
import { getConnectedSupplier, listBuyerCatalog } from "@/server/domain/buyer/catalog";
import { getCart } from "@/server/domain/orders/cart";
import { conditionsFor } from "@/lib/pricing/conditions";
import { formatBp } from "@/lib/pricing/conditions";
import { getTermsState, loadBuyerPricing } from "@/server/domain/pricing/conditions";
import { ShoppingCart } from "lucide-react";
import { NotFoundError } from "@/server/domain/errors";
import { getFormats } from "@/server/i18n/formats";

export default async function SupplierCatalogPage(props: PageProps<"/buyer/suppliers/[id]">) {
  const t = await getTranslations("buyer");
  return (
    <>
      <Button asChild variant="ghost" size="sm" className="mb-2 -ml-3 text-muted-foreground">
        <Link href="/buyer/suppliers">
          <ArrowLeft />
          {t("suppliersTitle")}
        </Link>
      </Button>
      <Catalog {...props} />
    </>
  );
}

function one(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

async function Catalog({ params, searchParams }: PageProps<"/buyer/suppliers/[id]">) {
  const fmt = await getFormats();
  const ctx = await requireBuyer();
  const t = await getTranslations("buyer");
  const tc = await getTranslations("common");
  const { id } = await params;
  const query = await searchParams;
  const q = one(query.q).slice(0, 100);
  const categoryId = one(query.category);
  const page = Number.parseInt(one(query.page), 10) || 1;

  const notFoundOn404 = (error: unknown): never => {
    if (error instanceof NotFoundError) notFound();
    throw error;
  };
  const supplier = await getConnectedSupplier(ctx, id).catch(notFoundOn404);
  const catalog = await listBuyerCatalog(ctx, id, { q, categoryId, page }).catch(notFoundOn404);
  const cart = await getCart(ctx, id);
  const seen = { userId: ctx.userId, orgId: ctx.orgId, supplierOrgId: id };
  if (q) track({ ...seen, name: "search", term: q, results: catalog.total });
  else track({ ...seen, name: "catalog_view" });
  const tu = await getTranslations("units");
  const pricing = await loadBuyerPricing(ctx.orgId, id);
  const terms = await getTermsState(ctx, id).catch(() => null);
  // Per product: the quantity discounts that apply to it, as text ("from 10 kg: -5%").
  const tierHints = new Map<string, string[]>();
  for (const p of catalog.items) {
    const tiers = conditionsFor(pricing.rules, p.id).tiers;
    if (tiers.length) tierHints.set(p.id, tiers.map((tier) => t("terms.tierRow", { qty: `${fmt.qty(tier.minQtyMilli)} ${tu(p.unit)}`, change: formatBp(tier.adjustBp) })));
  }
  const views = await toProductViews(catalog.items, supplier, new Map(cart.lines.map((l) => [l.productId, l.qtyMilli])), tierHints);
  const tcart = await getTranslations("cart");

  const filterHref = (category: string) => {
    const search = new URLSearchParams();
    if (q) search.set("q", q);
    if (category) search.set("category", category);
    const qs = search.toString();
    return `/buyer/suppliers/${id}${qs ? `?${qs}` : ""}`;
  };

  return (
    <div className="space-y-6">
      <div>
        <PageHeader title={supplier.name} />
        <div className="-mt-3 space-y-1 text-sm text-muted-foreground">
          <p>
            {supplier.minOrderMinor > 0 ? `${t("minOrder", { amount: fmt.money(supplier.minOrderMinor, supplier.currency) })} · ` : null}
            {supplier.pricesIncludeVat ? t("vatIncluded") : t("vatExcluded")}
          </p>
          {supplier.deliveryArea ? <p>{t("deliveryArea", { area: supplier.deliveryArea })}</p> : null}
          {supplier.orderCutoffNote ? <p>{t("cutoff", { note: supplier.orderCutoffNote })}</p> : null}
          <p className="flex items-center gap-1.5">
            <Phone aria-hidden className="size-3.5" />
            <a href={`tel:${supplier.phone}`} className="tabular-nums hover:underline">{formatPhone(supplier.phone)}</a>
          </p>
        </div>
        {supplier.deliveryTerms ? (
          <details className="mt-3 text-sm">
            <summary className="cursor-pointer font-medium">{t("deliveryTerms")}</summary>
            <p className="mt-2 whitespace-pre-line text-muted-foreground">{supplier.deliveryTerms}</p>
          </details>
        ) : null}
      </div>

      {terms ? (
        <PaymentTerms
          view={{
            supplierOrgId: id,
            supplierName: supplier.name,
            current: terms.current,
            pending: terms.pending ? { method: terms.pending.method, intervalDays: terms.pending.intervalDays } : null,
            lastDeclined: terms.lastDeclined,
            methods: terms.methods,
            intervals: terms.intervals,
            tiers: terms.tiers.map((tier) => t("terms.tierRow", { qty: fmt.qty(tier.minQtyMilli), change: formatBp(tier.adjustBp) })),
          }}
        />
      ) : null}

      <form method="get" className="flex max-w-xl gap-2">
        {categoryId ? <input type="hidden" name="category" value={categoryId} /> : null}
        <label htmlFor="q" className="sr-only">{tc("search")}</label>
        <Input id="q" name="q" type="search" defaultValue={q} placeholder={tc("searchPlaceholder")} />
        <Button type="submit" variant="outline" aria-label={tc("search")}>
          <Search />
        </Button>
      </form>

      {catalog.categories.length > 1 ? (
        <nav aria-label={t("allCategories")} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
          {[{ id: "", name: t("allCategories") }, ...catalog.categories].map((c) => {
            const active = (categoryId || "") === c.id;
            return (
              <Link
                key={c.id || "all"}
                href={filterHref(c.id)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-11 md:min-h-9 shrink-0 items-center rounded-full border px-3 text-sm",
                  active ? "border-brand bg-brand-soft text-brand" : "border-border hover:bg-muted",
                )}
              >
                {c.name}
              </Link>
            );
          })}
        </nav>
      ) : null}

      {catalog.items.length === 0 ? (
        <EmptyState
          icon={PackageSearch}
          title={q || categoryId ? t("searchEmpty") : t("catalogEmpty")}
          body={q ? t("searchHint") : undefined}
        />
      ) : (
        <>
          <div data-stagger className="glass px-4 md:grid md:grid-cols-2 md:gap-x-8 xl:grid-cols-3">
            {views.map((p) => (
              <ProductCard key={p.id} product={p} layout="row" />
            ))}
          </div>
          <Pagination
            basePath={`/buyer/suppliers/${id}`}
            params={{ q, category: categoryId }}
            page={catalog.page}
            pageCount={catalog.pageCount}
          />
        </>
      )}

      {cart.lines.length > 0 ? (
        // Above the mobile bottom nav; plain block at the end on desktop.
        <div className="sticky bottom-20 z-20 md:bottom-4">
          <Link
            href={`/buyer/checkout/${id}`}
            className="flex items-center justify-between gap-3 rounded-xl bg-primary px-4 py-3 text-sm font-medium text-primary-foreground shadow-lg"
          >
            <span className="flex items-center gap-2">
              <ShoppingCart aria-hidden className="size-4" />
              {tcart("bar", { count: cart.lines.length, total: fmt.money(cart.totals.totalMinor, supplier.currency) })}
            </span>
            <span>{tcart("checkout")}</span>
          </Link>
        </div>
      ) : null}
    </div>
  );
}
