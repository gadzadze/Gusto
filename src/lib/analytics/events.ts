/** Everything 202 records about use. A new name needs a label under `admin.metrics.events`. */
export const USAGE_EVENTS = [
  "sign_in",
  "home_view",
  "search",
  "catalog_view",
  "cart_add",
  "checkout_view",
  "reorder",
  "pick_list_view",
] as const;

export type UsageEventName = (typeof USAGE_EVENTS)[number];

/** The same thing by the same person within this time counts once: a page re-renders after every press of "+". */
export const USAGE_REPEAT_MINUTES = 30;

/** How long a record is kept. The privacy policy states this number. */
export const USAGE_RETENTION_DAYS = 180;

/** A search as it is stored: trimmed, single spaces, lower case, at most 100 characters. */
export function normalizeTerm(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase().slice(0, 100).trim();
}
