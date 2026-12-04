import { describe, expect, it } from "vitest";
import { parseOrderReference, showReference } from "@/lib/orders/reference";

describe("order reference", () => {
  it("finds the counter in every way people write an order number", () => {
    for (const text of ["261204-1003", "261204 1003", " 1003 ", "GST-1003", "gst 1003", "1003"]) expect(parseOrderReference(text)).toBe(1003);
  });
  it("rejects anything else", () => {
    for (const text of ["", "cheese", "26-1003", "261204-", "GST-10x3", "0"]) expect(parseOrderReference(text)).toBeNull();
  });
  it("shows the stored reference, and the counter only when that is all there is", () => {
    expect(showReference("261204-1003", 1003)).toBe("261204-1003");
    expect(showReference(null, 1003)).toBe("1003");
    expect(showReference(undefined, null)).toBe("");
  });
});
