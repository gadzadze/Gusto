import { track } from "@/server/analytics/track";
import { waybillEnabled } from "@/server/features";
import { ArrowLeft, Printer } from "lucide-react";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/app-shell/page-header";
import { PickCheck } from "@/components/orders/pick-check";
import { PrintButton } from "@/components/orders/print-button";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { parseDateInput, todayIn } from "@/lib/dates";
import { requireSupplier } from "@/server/auth/guards";
import { BrandScope } from "@/components/orders/brand-scope";
import { listMyBrands } from "@/server/domain/suppliers/brands";
import { getPickList } from "@/server/domain/orders/pick-list";
import { getDb } from "@/server/db/client";
import { organizations } from "@/server/db/schema";
import { eq } from "drizzle-orm";
import { getFormats } from "@/server/i18n/formats";

export default async function PickPage({ searchParams }: PageProps<"/supplier/orders/pick">) {
  const t = await getTranslations("orders.pick");
  return (
    <>
      <Button asChild variant="ghost" size="sm" className="mb-2 -ml-3 text-muted-foreground print:hidden">
        <Link href="/supplier/orders?status=confirmed">
          <ArrowLeft />
          {t("back")}
        </Link>
      </Button>
      <PageHeader title={t("title")} />
      <Pick searchParams={searchParams} />
    </>
  );
}

async function Pick({ searchParams }: Pick<PageProps<"/supplier/orders/pick">, "searchParams">) {
  const fmt = await getFormats();
  const ctx = await requireSupplier();
  track({ name: "pick_list_view", userId: ctx.userId, orgId: ctx.orgId });
  const t = await getTranslations("orders.pick");
  const tu = await getTranslations("units");
  const tw = await getTranslations("waybill");
  const format = await getFormatter();
  const params = await searchParams;
  const [org] = await getDb().select({ timezone: organizations.timezone }).from(organizations).where(eq(organizations.id, ctx.orgId));
  const raw = typeof params.day === "string" ? params.day : "";
  const day = raw === "none" ? "none" : (parseDateInput(raw) ?? todayIn(org?.timezone ?? "UTC"));
  const brands = await listMyBrands(ctx);
  const all = params.brand === "all" && brands.length > 1;
  const list = await getPickList(ctx, day, all);
  const brandQ = all ? "&brand=all" : "";
  const view = params.view === "stops" ? "stops" : "products";
  const dayLabel = day === "none" ? t("noDay") : format.dateTime(new Date(`${day}T00:00:00Z`), { dateStyle: "full", timeZone: "UTC" });

  return (
    <div className="space-y-6">
      {brands.length > 1 ? <BrandScope all={all} thisHref={`/supplier/orders/pick?day=${day}`} allHref={`/supplier/orders/pick?day=${day}&brand=all`} /> : null}
      <form method="get" className="flex flex-wrap items-end gap-2 print:hidden">
        {all ? <input type="hidden" name="brand" value="all" /> : null}
        <div className="space-y-1">
          <label htmlFor="day" className="text-sm font-medium">{t("day")}</label>
          <Input id="day" name="day" type="date" defaultValue={day === "none" ? "" : day} className="w-48" />
        </div>
        <Button type="submit" variant="outline">{t("show")}</Button>
        <Button asChild variant={day === "none" ? "brandTonal" : "outline"}><Link href={`/supplier/orders/pick?day=none${brandQ}`} aria-current={day === "none" ? "page" : undefined}>{t("noDayLink")}</Link></Button>
        {list.orders.length > 0 ? <PrintButton label={t("print")} /> : null}
      </form>

      <h2 className="text-lg font-semibold">{dayLabel}</h2>
      {list.orders.length === 0 ? (
        <EmptyState icon={Printer} title={t("emptyTitle")} />
      ) : (
        <>
          <p className="text-sm text-muted-foreground">{t("summary", { orders: list.orders.length })}</p>
          <nav aria-label={t("viewLabel")} className="grid grid-cols-2 gap-1 rounded-xl bg-[#e6e8ec] dark:bg-muted p-1 print:hidden sm:max-w-md">
            {(["products", "stops"] as const).map((v) => (
              <Link
                key={v}
                href={`/supplier/orders/pick?day=${day}&view=${v}${brandQ}`}
                replace
                aria-current={view === v ? "true" : undefined}
                className={`inline-flex min-h-11 items-center justify-center rounded-lg px-3 text-sm font-medium ${view === v ? "bg-card dark:bg-surface shadow-sm ring-1 ring-border" : "text-muted-foreground hover:text-foreground"}`}
              >
                {t(v === "products" ? "viewProducts" : "viewStops")}
              </Link>
            ))}
          </nav>
          <p className="text-sm text-muted-foreground">{t(view === "products" ? "hintProducts" : "hintStops")}</p>
          {view === "products" ? (
            list.groups.map((g) => (
              <section key={g.category} className="space-y-1 break-inside-avoid">
                <h3 className="text-sm font-semibold text-muted-foreground">{g.category || t("otherCategory")}</h3>
                <ul className="glass">
                  {g.rows.map((r) => (
                    <li key={r.key}>
                      <PickCheck storageKey={`pick:${day}:p:${r.key}`}>
                        <span className="flex items-baseline justify-between gap-3">
                          <span className="min-w-0">
                            {r.name}
                            {all && r.parts[0] ? <span className="block text-xs font-medium text-brand">{r.parts[0].supplierName}</span> : null}
                            {r.sku ? <span className="block text-xs text-muted-foreground">{r.sku}</span> : null}
                          </span>
                          <span className="whitespace-nowrap tabular-nums text-base font-semibold">
                            {fmt.qty(r.qtyMilli)} {tu(r.unit as "kg")}
                          </span>
                        </span>
                        {r.parts.length > 1 ? (
                          <span className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-muted-foreground">
                            {r.parts.map((part) => (
                              <span key={part.orderNumber}>
                                {part.buyerName}: <b className="font-semibold text-foreground">{fmt.qty(part.qtyMilli)}</b>
                              </span>
                            ))}
                          </span>
                        ) : null}
                      </PickCheck>
                    </li>
                  ))}
                </ul>
              </section>
            ))
          ) : (
            <ol className="space-y-4">
              {list.orders.map((o, index) => (
                <li key={o.id} className="break-inside-avoid space-y-1">
                  <div className="text-sm">
                    <span className="mr-2 inline-flex size-6 items-center justify-center rounded-full bg-brand-soft text-xs font-semibold text-brand">{index + 1}</span>
                    <Link href={all ? `/o/${o.number}` : `/supplier/orders/${o.id}`} className="font-medium tabular-nums hover:underline">{o.reference}</Link>{" "}
                    <b>{o.buyerName}</b>
                    {!all && waybillEnabled() ? <Link href={`/supplier/orders/${o.id}/waybill`} className="ml-2 text-xs text-brand underline-offset-2 hover:underline print:hidden">{tw("open")}</Link> : null}
                    {all ? <span className="ml-2 rounded-full bg-brand-soft px-2 py-0.5 text-xs font-medium text-brand">{o.supplierName}</span> : null}
                    <span className="block pl-8 text-muted-foreground">
                      {o.address}, {o.city}
                      {o.instructions ? ` · ${o.instructions}` : ""}
                    </span>
                    {o.note ? <span className="block pl-8 text-muted-foreground">{o.note}</span> : null}
                  </div>
                  <ul className="glass">
                    {(list.stopLines[o.id] ?? []).map((line) => (
                      <li key={line.key}>
                        <PickCheck storageKey={`pick:${day}:s:${o.id}:${line.key}`}>
                          <span className="flex items-baseline justify-between gap-3">
                            <span className="min-w-0">{line.name}</span>
                            <span className="whitespace-nowrap tabular-nums font-semibold">
                              {fmt.qty(line.qtyMilli)} {tu(line.unit as "kg")}
                            </span>
                          </span>
                        </PickCheck>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </div>
  );
}
