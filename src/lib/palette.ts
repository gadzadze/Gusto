import { parseOrderReference } from "@/lib/orders/reference";

/** "261204-1004", "GST-1004", "gst 1004" or "1004" → 1004; anything else → null (the command palette's order-number lookup). */
export function orderNumberFrom(query: string): number | null {
  const n = parseOrderReference(query);
  return n !== null && n >= 1000 && n < 1_000_000_000 ? n : null;
}
