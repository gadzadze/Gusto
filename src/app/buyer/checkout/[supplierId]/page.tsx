import { UnitPrice } from "@/components/orders/unit-price";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/app-shell/page-header";
import { TotalsBlock } from "@/components/orders/totals-block";
import { Button } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form-alert";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { track } from "@/server/analytics/track";
import { requireBuyer } from "@/server/auth/guards";
import { addDays, MAX_DELIVERY_DAYS_AHEAD, todayIn } from "@/lib/dates";
import { listAddresses } from "@/server/domain/buyer/addresses";
import { NotFoundError } from "@/server/domain/errors";
import { getCart } from "@/server/domain/orders/cart";
import { CheckoutForm } from "./checkout-form";
import { getFormats } from "@/server/i18n/formats";

export default async function CheckoutPage(props: PageProps<"/buyer/checkout/[supplierId]">) {
  const t = await getTranslations("checkout");
  const tc = await getTranslations("cart");
  return (
    <>
      <Button asChild variant="ghost" size="sm" className="mb-2 -ml-3 text-muted-foreground">
        <Link href="/buyer/cart">
          <ArrowLeft />
          {tc("title")}
        </Link>
      </Button>
      <PageHeader title={t("title")} />
      <Checkout {...props} />
    </>
  );
}

async function Checkout({ params }: PageProps<"/buyer/checkout/[supplierId]">) {
  const fmt = await getFormats();
  const ctx = await requireBuyer();
  const t = await getTranslations("checkout");
  const tc = await getTranslations("cart");
  const to = await getTranslations("orders.detail");
  const tu = await getTranslations("units");
  const tb = await getTranslations("buyer");
  const { supplierId } = await params;
  const cart = await getCart(ctx, supplierId).catch((error: unknown) => {
    if (error instanceof NotFoundError) notFound();
    throw error;
  });
  if (cart.lines.length === 0) redirect("/buyer/cart");
  track({ name: "checkout_view", userId: ctx.userId, orgId: ctx.orgId, supplierOrgId: supplierId });
  const addresses = await listAddresses(ctx);
  const orderable = cart.lines.filter((l) => l.problem === null);
  const canSubmit = orderable.length === cart.lines.length && cart.shortfallMinor === 0;
  const currency = cart.supplier.currency;

  return (
    <div className="max-w-3xl space-y-6">
      <section className="space-y-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-semibold">{cart.supplier.name}</h2>
          <Link href="/buyer/cart" className="text-sm font-medium text-brand hover:underline">{t("editCart")}</Link>
        </div>
        {/* Phone: the product name gets the whole width; quantity and price sit under it, the line total on the right. */}
        <ul data-stagger className="glass px-4 sm:hidden">
          {cart.lines.map((l) => (
            <li key={l.productId} className="flex items-start justify-between gap-3 py-3">
              <span className="min-w-0">
                <span className="block font-medium leading-snug">{l.name}</span>
                <span className="mt-0.5 block text-sm tabular-nums text-muted-foreground">
                  {fmt.input(l.qtyMilli)} {tu(l.unit)} × <UnitPrice price={fmt.money(l.unitPriceMinor, currency)} listPrice={fmt.money(l.listPriceMinor, currency)} adjustBp={l.adjustBp} />
                </span>
                {l.problem ? (
                  <span className="block text-sm text-destructive">
                    {l.problem === "unavailable" ? tc("problemUnavailable") : tc("problemQuantity")}
                  </span>
                ) : null}
              </span>
              <span className="shrink-0 font-medium tabular-nums">{fmt.money(l.lineTotalMinor, currency)}</span>
            </li>
          ))}
        </ul>
        <div className="max-sm:hidden">
        <Table>
          <THead>
            <TR>
              <TH>{to("product")}</TH>
              <TH className="text-right">{to("qty")}</TH>
              <TH className="hidden text-right lg:table-cell">{to("price")}</TH>
              <TH className="text-right">{to("lineTotal")}</TH>
            </TR>
          </THead>
          <TBody>
            {cart.lines.map((l) => (
              <TR key={l.productId}>
                <TD>
                  {l.name}
                  {l.problem ? (
                    <span className="block text-xs text-destructive">
                      {l.problem === "unavailable" ? tc("problemUnavailable") : tc("problemQuantity")}
                    </span>
                  ) : null}
                </TD>
                <TD className="whitespace-nowrap text-right tabular-nums">{fmt.input(l.qtyMilli)} {tu(l.unit)}</TD>
                <TD className="hidden whitespace-nowrap text-right tabular-nums lg:table-cell"><UnitPrice price={fmt.money(l.unitPriceMinor, currency)} listPrice={fmt.money(l.listPriceMinor, currency)} adjustBp={l.adjustBp} /></TD>
                <TD className="whitespace-nowrap text-right tabular-nums">{fmt.money(l.lineTotalMinor, currency)}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
        </div>
        <p className="text-sm text-muted-foreground">
          {cart.terms.method || cart.terms.intervalDays !== null
            ? tb("terms.current", {
                terms: [
                  cart.terms.method ? tb(`terms.method.${cart.terms.method}`) : null,
                  cart.terms.intervalDays === null ? null : cart.terms.intervalDays === 0 ? tb("terms.onDelivery") : tb("terms.days", { count: cart.terms.intervalDays }),
                ]
                  .filter(Boolean)
                  .join(", "),
              })
            : tb("terms.currentStandard")}{" "}
          <Link href={`/buyer/suppliers/${cart.supplier.id}`} className="font-medium text-brand underline-offset-2 hover:underline">{tb("terms.title")}</Link>
        </p>
        <TotalsBlock {...cart.totals} currency={currency} />
        {cart.shortfallMinor > 0 ? (
          <FormAlert tone="error">{tc("shortfall", { amount: fmt.money(cart.shortfallMinor, currency) })}</FormAlert>
        ) : null}
      </section>

      <CheckoutForm
        supplierOrgId={cart.supplier.id}
        minDate={todayIn(cart.supplier.timezone)}
        maxDate={addDays(todayIn(cart.supplier.timezone), MAX_DELIVERY_DAYS_AHEAD)}
        canSubmit={canSubmit}
        expected={orderable.map((l) => ({ productId: l.productId, qtyMilli: l.qtyMilli, unitPriceMinor: l.unitPriceMinor }))}
        addresses={addresses.map((a) => ({
          id: a.id,
          label: [a.addressLine, a.city, a.instructions].filter(Boolean).join(" · "),
        }))}
      />
    </div>
  );
}
