import { PageSlide } from "@/components/motion/page-slide";
import { ChevronRight, FileUp, PackageSearch, Plus, Search } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Pagination } from "@/components/app-shell/pagination";
import { PageHeader } from "@/components/app-shell/page-header";
import { BulkPageCheck, BulkRowCheck, BulkSelection } from "@/components/catalog/product-bulk";
import { FilterToggle } from "@/components/catalog/filter-toggle";
import { SavedFilters, type SavedView } from "@/components/catalog/saved-filters";
import { ProductImage } from "@/components/catalog/product-image";
import { ProductRowDelete } from "@/components/catalog/product-row-delete";
import { ProductStatusBadge } from "@/components/catalog/product-status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/ui/notice";
import { Select } from "@/components/ui/select";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { requireSupplier } from "@/server/auth/guards";
import { listActiveCategories } from "@/server/domain/catalog/categories";
import { getProductsUsage, isUuid, listSupplierProducts } from "@/server/domain/catalog/products";
import { getSupplierSettings } from "@/server/domain/catalog/supplier-settings";
import { listSavedFilters } from "@/server/domain/filters/saved-filters";
import { canonicalProductQuery } from "@/lib/saved-filters";
import { getFormats } from "@/server/i18n/formats";
import { cn } from "@/lib/utils";

export default async function ProductsPage({ searchParams }: PageProps<"/supplier/products">) {
  const t = await getTranslations("products");
  return (
    <PageSlide>
      <PageHeader title={t("title")} />
      <ProductList searchParams={searchParams} />
    </PageSlide>
  );
}

/** The selection bar only exists for companies that can change their catalog. */
function MaybeBulk({
  readOnly,
  categories,
  usage,
  pageIds,
  children,
}: {
  readOnly: boolean;
  categories: { id: string; name: string }[];
  usage: Record<string, { openOrders: number; orderLines: number }>;
  pageIds: string[];
  children: React.ReactNode;
}) {
  if (readOnly) return <>{children}</>;
  return <BulkSelection categories={categories} usage={usage} pageIds={pageIds}>{children}</BulkSelection>;
}

function one(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

async function ProductList({ searchParams }: Pick<PageProps<"/supplier/products">, "searchParams">) {
  const fmt = await getFormats();
  const ctx = await requireSupplier();
  const t = await getTranslations("products");
  const tc = await getTranslations("common");
  const tu = await getTranslations("units");

  const params = await searchParams;
  const q = one(params.q).slice(0, 100);
  const categoryId = isUuid(one(params.category)) ? one(params.category) : "";
  const statusParam = one(params.status);
  const status = statusParam === "active" || statusParam === "inactive" ? statusParam : "all";
  const lowStock = one(params.stock) === "low";
  const page = Number.parseInt(one(params.page), 10) || 1;

  const [list, categories, settings, saved] = await Promise.all([
    listSupplierProducts(ctx, { q, categoryId: categoryId || undefined, status, lowStock, page }),
    listActiveCategories(),
    getSupplierSettings(ctx),
    listSavedFilters(ctx, "products"),
  ]);
  const readOnly = ctx.orgStatus === "suspended";
  const usage = readOnly ? new Map() : await getProductsUsage(ctx, list.items.map((p) => p.id));
  const usageOf = (id: string): { openOrders: number; orderLines: number } => usage.get(id) ?? { openOrders: 0, orderLines: 0 };
  const currentQuery = canonicalProductQuery({ q, category: categoryId, status: status === "all" ? "" : status, stock: lowStock ? "low" : "" });
  const views: SavedView[] = saved.map((v) => ({ id: v.id, name: v.name, href: v.query ? `/supplier/products?${v.query}` : "/supplier/products", active: v.query === currentQuery }));
  const filtered = Boolean(q || categoryId || status !== "all" || lowStock);

  return (
    <div className="space-y-5">
      {readOnly ? <Notice icon={PackageSearch} title={t("suspendedReadOnly")} /> : null}

      <form method="get" className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_14rem_12rem_14rem_auto]">
        <label className="sr-only" htmlFor="q">{tc("search")}</label>
        <Input id="q" name="q" type="search" defaultValue={q} placeholder={tc("searchPlaceholder")} className="sm:col-span-2 lg:col-span-1" />
        <FilterToggle label={t("filters.title")} count={[categoryId, status !== "all", lowStock].filter(Boolean).length}>
        <label className="sr-only" htmlFor="category">{t("filters.category")}</label>
        <Select id="category" name="category" defaultValue={categoryId}>
          <option value="">{t("filters.category")}: {tc("all")}</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </Select>
        <label className="sr-only" htmlFor="status">{t("filters.status")}</label>
        <Select id="status" name="status" defaultValue={status}>
          <option value="all">{t("filters.status")}: {tc("all")}</option>
          <option value="active">{t("filters.active")}</option>
          <option value="inactive">{t("filters.inactive")}</option>
        </Select>
        <label className="sr-only" htmlFor="stock">{t("filters.stock")}</label>
        <Select id="stock" name="stock" defaultValue={lowStock ? "low" : ""}>
          <option value="">{t("filters.stock")}: {tc("all")}</option>
          <option value="low">{t("filters.stockLow")}</option>
        </Select>
        <Button type="submit" variant="outline" className="sm:col-span-2 lg:col-span-1">
          <Search />
          {tc("apply")}
        </Button>
        </FilterToggle>
      </form>

      {readOnly ? null : (
        <SavedFilters views={views} currentQuery={currentQuery} canSave={currentQuery !== "" && !views.some((v) => v.active)} />
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">{tc("total", { count: list.total })}</p>
        {readOnly ? null : (
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link href="/supplier/products/import">
                <FileUp />
                {t("import")}
              </Link>
            </Button>
            <Button asChild>
              <Link href="/supplier/products/new">
                <Plus />
                {t("new")}
              </Link>
            </Button>
          </div>
        )}
      </div>

      {list.items.length === 0 ? (
        filtered ? (
          <EmptyState icon={PackageSearch} title={t("noResultsTitle")} body={t("noResultsBody")} />
        ) : (
          <EmptyState icon={PackageSearch} title={t("emptyTitle")} body={t("emptyBody")} />
        )
      ) : (
        <MaybeBulk readOnly={readOnly} categories={categories.map((c) => ({ id: c.id, name: c.name }))} usage={Object.fromEntries(usage)} pageIds={list.items.map((p) => p.id)}>
          {/* Desktop table */}
          <div className="hidden md:block">
            <Table>
              <THead>
                <TR>
                  {readOnly ? null : <TH className="w-12"><BulkPageCheck ids={list.items.map((p) => p.id)} /></TH>}
                  <TH>{t("columns.product")}</TH>
                  <TH>{t("columns.category")}</TH>
                  <TH className="text-right">{t("columns.price")}</TH>
                  <TH className="text-right">{t("columns.stock")}</TH>
                  <TH>{t("columns.status")}</TH>
                  {readOnly ? null : <TH><span className="sr-only">{t("delete.button")}</span></TH>}
                </TR>
              </THead>
              <TBody>
                {list.items.map((p) => (
                  <TR key={p.id} className="hover:bg-muted/50">
                    {readOnly ? null : <TD className="w-12"><BulkRowCheck id={p.id} name={p.name} /></TD>}
                    <TD>
                      <Link transitionTypes={["nav-forward"]} href={`/supplier/products/${p.id}`} className="flex items-center gap-3 font-medium hover:underline">
                        <ProductImage path={p.imagePath} alt="" size={40} />
                        <span className="min-w-0">
                          <span className="line-clamp-2 break-words">{p.name}</span>
                          <span className="block text-xs font-normal text-muted-foreground">
                            {[p.sku, p.brand, p.packDescription].filter(Boolean).join(" · ")}
                          </span>
                        </span>
                      </Link>
                    </TD>
                    <TD className="text-muted-foreground">{p.categoryName}</TD>
                    <TD className="whitespace-nowrap text-right tabular-nums">
                      {fmt.money(p.basePriceMinor, settings.currency)}{" "}
                      <span className="text-muted-foreground">{t("perUnit", { unit: tu(p.unit) })}</span>
                    </TD>
                    <TD className="whitespace-nowrap text-right tabular-nums">
                      {p.stockMilli === null ? (
                        <span className="text-muted-foreground">{t("stockNotTracked")}</span>
                      ) : (
                        <>
                          {fmt.qty(p.stockMilli)} <span className="text-muted-foreground">{tu(p.unit)}</span>
                          {p.stockMilli <= 0 ? <Badge className="ml-2">{t("stockLowBadge")}</Badge> : null}
                        </>
                      )}
                    </TD>
                    <TD><ProductStatusBadge isActive={p.isActive} /></TD>
                    {readOnly ? null : (
                      <TD className="text-right">
                        <ProductRowDelete productId={p.id} name={p.name} {...usageOf(p.id)} />
                      </TD>
                    )}
                  </TR>
                ))}
              </TBody>
            </Table>
          </div>
          {/* Phone list: the whole row opens the product; delete lives on the product page and in the selection bar. */}
          <ul className="glass md:hidden">
            {list.items.map((p) => (
              <li key={p.id} className="flex items-center">
                {readOnly ? null : <BulkRowCheck id={p.id} name={p.name} />}
                <Link
                  transitionTypes={["nav-forward"]}
                  href={`/supplier/products/${p.id}`}
                  className={cn("flex min-w-0 flex-1 items-center gap-3 py-3 pr-3", readOnly && "pl-3")}
                >
                  <ProductImage path={p.imagePath} alt="" size={48} />
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 font-medium leading-snug">{p.name}</span>
                    <span className="mt-0.5 block text-sm tabular-nums text-muted-foreground">
                      <span className="text-foreground">{fmt.money(p.basePriceMinor, settings.currency)}</span> {t("perUnit", { unit: tu(p.unit) })}
                      {p.stockMilli === null ? "" : ` · ${t("columns.stock")}: ${fmt.qty(p.stockMilli)} ${tu(p.unit)}`}
                    </span>
                    {p.isActive ? null : (
                      <span className="mt-1 block">
                        <ProductStatusBadge isActive={false} />
                      </span>
                    )}
                  </span>
                  <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>
          <Pagination
            basePath="/supplier/products"
            params={{ q, category: categoryId, status: status === "all" ? undefined : status, stock: lowStock ? "low" : undefined }}
            page={list.page}
            pageCount={list.pageCount}
          />
        </MaybeBulk>
      )}
    </div>
  );
}
