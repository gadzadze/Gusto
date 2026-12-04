import { describe, expect, it } from "vitest";
import { dayGroup } from "@/lib/orders/groups";

const tz = "Asia/Tbilisi";
describe("order list day groups", () => {
  it("puts an order under today, yesterday, this week or earlier on the company's calendar", () => {
    const today = "2026-12-04";
    expect(dayGroup(new Date("2026-12-04T08:00:00Z"), today, tz)).toBe("today");
    expect(dayGroup(new Date("2026-12-03T10:00:00Z"), today, tz)).toBe("yesterday");
    expect(dayGroup(new Date("2026-12-01T10:00:00Z"), today, tz)).toBe("week");
    expect(dayGroup(new Date("2026-11-20T10:00:00Z"), today, tz)).toBe("earlier");
  });
  it("uses the company's day, not UTC's (after 20:00 UTC it is already tomorrow in Tbilisi)", () => {
    expect(dayGroup(new Date("2026-12-03T21:30:00Z"), "2026-12-04", tz)).toBe("today");
  });
});
