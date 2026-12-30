import { PackageSearch } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/app-shell/page-header";
import { ProductCard } from "@/components/buyer/product-card";
import { toProductViews } from "@/components/buyer/product-view";
import { BuyerSearchForm } from "@/components/buyer/search-form";
import { ListSection } from "@/components/dashboard/list-section";
import { EmptyState } from "@/components/ui/empty-state";
import { track } from "@/server/analytics/track";
import { requireBuyer } from "@/server/auth/guards";
import { listConnectedSuppliers, searchConnectedCatalogs } from "@/server/domain/buyer/catalog";
import { cartQuantities } from "@/server/domain/orders/cart";
import { voiceOrderEnabled } from "@/server/voice/config";

export default async function BuyerSearchPage({ searchParams }: PageProps<"/buyer/search">) {
  const t = await getTranslations("buyer");
  return (
    <>
      <PageHeader title={t("searchTitle")} />
      <Results searchParams={searchParams} />
    </>
  );
}

async function Results({ searchParams }: Pick<PageProps<"/buyer/search">, "searchParams">) {
  const ctx = await requireBuyer();
  const t = await getTranslations("buyer");
  const { q: raw } = await searchParams;
  const q = (Array.isArray(raw) ? raw[0] : raw)?.trim().slice(0, 100) ?? "";
  const voice = voiceOrderEnabled() && ctx.orgStatus === "active" ? (await listConnectedSuppliers(ctx)).filter((s) => s.productCount > 0).map((s) => ({ name: s.name, count: s.productCount })) : [];
  const matches = q ? await searchConnectedCatalogs(ctx, q) : [];
  if (q) track({ name: "search", userId: ctx.userId, orgId: ctx.orgId, term: q, results: matches.reduce((n, g) => n + g.totalMatches, 0) });
  const groups = await Promise.all(
    matches.map(async (g) => ({
      ...g,
      views: await toProductViews(g.items, g.supplier, await cartQuantities(ctx, g.supplier.id)),
    })),
  );

  return (
    <div className="space-y-6">
      <BuyerSearchForm defaultValue={q} voiceSuppliers={voice.length > 0 ? voice : undefined} />
      {!q ? (
        <p className="text-sm text-muted-foreground">{t("searchHint")}</p>
      ) : groups.length === 0 ? (
        <EmptyState icon={PackageSearch} title={t("searchEmpty")} body={t("searchHint")} />
      ) : (
        groups.map((group) => (
          <ListSection
            key={group.supplier.id}
            id={`search-${group.supplier.id}`}
            title={group.supplier.name}
            action={
              group.totalMatches > group.items.length
                ? { href: `/buyer/suppliers/${group.supplier.id}?q=${encodeURIComponent(q)}`, label: t("showMore", { count: group.totalMatches }) }
                : undefined
            }
          >
            <div className="md:grid md:grid-cols-2 md:gap-x-8 xl:grid-cols-3">
              {group.views.map((p) => (
                <ProductCard key={p.id} product={p} layout="row" />
              ))}
            </div>
          </ListSection>
        ))
      )}
    </div>
  );
}
