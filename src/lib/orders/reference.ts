/**
 * The number people see and quote for an order: `YYMMDD-NNNN`, the day it was placed on the supplier's calendar and
 * the order counter ("261204-1003"). It is stored on the order (`orders.reference`, set by a database trigger and never
 * changed), so every screen, email and message shows the same string. The counter alone is unique; the date is for people.
 * Never used for authorization.
 */

/**
 * What a person may type to find an order: "261204-1003", "261204 1003", "1003", or the old "GST-1003" / "gst 1003".
 * Returns the counter, or null if the text is not an order number.
 */
export function parseOrderReference(input: string): number | null {
  const m = /^\s*(?:gst[\s-]?)?(?:\d{6}[\s-])?(\d{1,12})\s*$/i.exec(input);
  if (!m) return null;
  const n = Number.parseInt(m[1], 10);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

/** A reference to show: the stored one, or the bare counter when only that is at hand (old data in a payload). */
export function showReference(reference: string | null | undefined, number: number | null): string {
  return reference || (number === null ? "" : String(number));
}
