import { PageSlide } from "@/components/motion/page-slide";
import { SuccessMark } from "@/components/ui/success-mark";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { BuyerCancelButton, ReorderButton } from "@/components/orders/order-buttons";
import { SaveRegularOrder } from "@/components/orders/regular-order-controls";
import { OrderView } from "@/components/orders/order-view";
import { WhatsappShare } from "@/components/orders/whatsapp-share";
import { Button } from "@/components/ui/button";
import { isoWeekdayIn } from "@/lib/dates";
import { availableActions } from "@/lib/orders/transitions";
import { requireBuyer } from "@/server/auth/guards";
import { NotFoundError } from "@/server/domain/errors";
import { getOrder } from "@/server/domain/orders/queries";

export default async function BuyerOrderPage(props: PageProps<"/buyer/orders/[id]">) {
  const t = await getTranslations("orders");
  return (
    <PageSlide>
      <Button asChild variant="ghost" size="sm" className="mb-2 -ml-3 text-muted-foreground">
        <Link href="/buyer/orders" transitionTypes={["nav-back"]}>
          <ArrowLeft />
          {t("title")}
        </Link>
      </Button>
      <Order {...props} />
    </PageSlide>
  );
}

/** Kept out of the component: reading the clock is not allowed while rendering. */
function olderThan(moment: Date, ms: number): boolean {
  return Date.now() - moment.getTime() > ms;
}

async function Order({ params, searchParams }: PageProps<"/buyer/orders/[id]">) {
  const ctx = await requireBuyer();
  const t = await getTranslations("orders");
  const { id } = await params;
  const query = await searchParams;
  const detail = await getOrder(ctx, id).catch((error: unknown) => {
    if (error instanceof NotFoundError) notFound();
    throw error;
  });
  const actions = availableActions(detail.order.status, "buyer");
  return (
    <div className="max-w-3xl space-y-6">
      {query.placed ? (
        <div role="status" className="flex items-center gap-4 rounded-xl border border-[var(--status-green-fg)]/20 bg-[var(--status-green-bg)] p-4 text-[var(--status-green-fg)]">
          <SuccessMark className="size-12" />
          <div className="min-w-0">
            <p className="font-semibold">{t("placed")}</p>
            <p className="text-sm opacity-90">{t("placedBody", { supplier: detail.order.supplierName })}</p>
          </div>
        </div>
      ) : null}
      {/* Just placed: the next step is right under the confirmation. */}
      {query.placed && detail.order.status === "pending" ? <WhatsappShare detail={detail} kind="to_supplier" prominent /> : null}
      <OrderView detail={detail} viewer="buyer" />
      {!query.placed && detail.order.status === "pending" ? (
        <div className="space-y-2">
          {olderThan(detail.order.createdAt, 24 * 60 * 60 * 1000) ? <p className="text-sm font-medium">{t("detail.stale")}</p> : null}
          <WhatsappShare detail={detail} kind="to_supplier" />
        </div>
      ) : null}
      <div className="flex flex-wrap items-start gap-3 pt-4">
        <ReorderButton orderId={id} />
        {detail.order.status !== "rejected" && detail.order.status !== "cancelled" ? (
          <SaveRegularOrder orderId={id} defaultName={detail.order.supplierName} defaultWeekday={isoWeekdayIn(detail.supplierTimezone, detail.order.createdAt)} />
        ) : null}
        {actions.includes("buyer_cancel") ? <BuyerCancelButton orderId={id} /> : null}
      </div>
    </div>
  );
}
