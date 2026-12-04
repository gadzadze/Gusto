import { getTranslations } from "next-intl/server";
import type { OrderStatus } from "@/server/db/schema";
import { cn } from "@/lib/utils";

const TONE: Record<OrderStatus, string> = {
  pending: "bg-[var(--status-amber-bg)] text-[var(--status-amber-fg)]",
  confirmed: "bg-[var(--status-blue-bg)] text-[var(--status-blue-fg)]",
  delivered: "bg-[var(--status-green-bg)] text-[var(--status-green-fg)]",
  rejected: "bg-[var(--status-gray-bg)] text-[var(--status-gray-fg)]",
  cancelled: "bg-[var(--status-gray-bg)] text-[var(--status-gray-fg)]",
};

/**
 * The status in a list: one fixed-size pill (the same width and height on every row, the word centred in it), no icon or dot.
 * The 1.5px top padding puts Georgian text at the visual middle: its letters reach further below the baseline than above it,
 * so plain centring looks about a pixel high (measured at 4x).
 */
export async function OrderStatusPill({ status, className }: { status: OrderStatus; className?: string }) {
  const t = await getTranslations("orderStatus");
  return (
    <span
      className={cn(
        "inline-flex h-6 w-[7.75rem] items-center justify-center whitespace-nowrap rounded-full pt-[1.5px] text-[12.5px] font-medium leading-none",
        TONE[status],
        className,
      )}
    >
      {t(status)}
    </span>
  );
}
