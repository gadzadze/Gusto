import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { FreshRow } from "@/components/motion/fresh-row";
import { OrderStatusPill } from "@/components/orders/order-status-pill";
import { ReviewSheet } from "@/components/orders/review-sheet";
import { dayGroup, LATE_AFTER_MS, type DayGroup } from "@/lib/orders/groups";
import { cn } from "@/lib/utils";
import type { OrderListItem } from "@/server/domain/orders/queries";
import { getFormats } from "@/server/i18n/formats";

type Heading = "waiting" | DayGroup;

/**
 * The order list, in the manner of an inbox: one tile per order with space between tiles (no divider lines, no chevron: the whole tile is the button), under quiet
 * headings (waiting for an answer, then today, yesterday, this week, earlier). Each tile has three lines:
 * who and when, what and how much, the order number and the status. The right-hand column is one column: date, total and
 * the fixed-size status pill share its right edge, so statuses line up from tile to tile.
 *
 * A supplier's order that waits for an answer is the row that opens the review panel (confirm or reject without leaving the
 * list). `allBrands`: the list spans several of the person's supplier companies, so a tile names its brand and opens through
 * /o/<number>, which switches to that company first.
 */
export async function OrderList({
  orders,
  viewer,
  allBrands = false,
  timezone,
  today,
  now = new Date(),
  pinWaiting = false,
}: {
  orders: OrderListItem[];
  viewer: "buyer" | "supplier";
  allBrands?: boolean;
  timezone: string;
  today: string;
  now?: Date;
  /** The list starts with the orders waiting for an answer (set when no status filter is chosen). */
  pinWaiting?: boolean;
}) {
  const fmt = await getFormats();
  const t = await getTranslations("orders");
  const format = await getFormatter();

  const sections: { heading: Heading; items: OrderListItem[] }[] = [];
  for (const o of orders) {
    const heading: Heading = pinWaiting && o.status === "pending" ? "waiting" : dayGroup(o.createdAt, today, timezone);
    const last = sections[sections.length - 1];
    if (last && last.heading === heading) last.items.push(o);
    else sections.push({ heading, items: [o] });
  }

  return (
    <div className="space-y-5">
      {sections.map((section) => (
        <section key={section.heading} aria-labelledby={`orders-${section.heading}`}>
          <h2 id={`orders-${section.heading}`} className="mb-2 px-1 text-sm font-medium text-muted-foreground">
            {t(`list.groups.${section.heading}`)}
          </h2>
          <ul className="space-y-2">
            {section.items.map((o) => {
              const waitingForMe = viewer === "supplier" && o.status === "pending";
              const ageMs = now.getTime() - o.createdAt.getTime();
              const late = waitingForMe && ageMs > LATE_AFTER_MS;
              const sameDay = dayGroup(o.createdAt, today, timezone) === "today";
              const when = waitingForMe
                ? format.relativeTime(o.createdAt, now)
                : sameDay
                  ? format.dateTime(o.createdAt, { hour: "2-digit", minute: "2-digit", timeZone: timezone })
                  : format.dateTime(o.createdAt, { day: "numeric", month: "short", timeZone: timezone });
              const day = o.deliveryDate ?? o.requestedDeliveryDate;
              const dueNow = o.status === "confirmed" && !!o.deliveryDate && o.deliveryDate <= today;
              const name = viewer === "supplier" ? o.buyerName : o.supplierName;
              const body = (
                <>
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className={cn("truncate", waitingForMe ? "font-semibold" : "font-medium")}>{name}</span>
                      <span className={cn("shrink-0 whitespace-nowrap text-sm tabular-nums", late ? "font-semibold text-[var(--status-amber-fg)]" : "text-muted-foreground")}>{when}</span>
                    </span>
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="truncate text-sm text-muted-foreground">
                        {[
                          allBrands ? o.supplierName : null,
                          t("list.items", { count: o.itemCount }),
                          day ? t("list.delivery", { date: format.dateTime(new Date(`${day}T12:00:00Z`), { day: "numeric", month: "short", timeZone: "UTC" }) }) : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                        {o.adjusted ? <span className="ml-1.5 text-[var(--status-blue-fg)]">· {t("list.adjusted")}</span> : null}
                        {dueNow ? <span className="ml-1.5 font-medium text-brand">· {t("list.deliverToday")}</span> : null}
                      </span>
                      <span className="shrink-0 whitespace-nowrap font-semibold tabular-nums">{fmt.money(o.totalMinor, o.currency)}</span>
                    </span>
                    <span className="flex items-center justify-between gap-3">
                      <span className="truncate text-sm tabular-nums tracking-wide text-muted-foreground">{o.reference}</span>
                      <OrderStatusPill status={o.status} className="shrink-0" />
                    </span>
                  </span>
                </>
              );
              const tile = "glass flex min-h-[5.5rem] w-full items-center gap-2 px-4 py-3 text-left hover:bg-muted/50";
              return (
                <FreshRow as="li" key={o.id} id={o.id}>
                  {waitingForMe && !allBrands ? (
                    <ReviewSheet orderId={o.id} number={o.reference} buyerName={o.buyerName} label={t("list.review")} className={cn(tile, "focus-visible:outline-2 focus-visible:outline-brand")} chevron={false}>
                      {body}
                    </ReviewSheet>
                  ) : (
                    <Link transitionTypes={["nav-forward"]} href={allBrands ? `/o/${o.number}` : `/${viewer}/orders/${o.id}`} className={tile}>
                      {body}
                    </Link>
                  )}
                </FreshRow>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
