import { describe, expect, it } from "vitest";
import en from "../../messages/en.json";
import { normalizeTerm, USAGE_EVENTS, USAGE_RETENTION_DAYS } from "@/lib/analytics/events";
import { csvCell, median, parsePeriod, toCsv, typicalGapDays } from "@/lib/analytics/stats";

describe("usage metrics arithmetic", () => {
  it("takes the median, and null for nothing", () => {
    expect(median([])).toBeNull();
    expect(median([5, 1, 3])).toBe(3);
    expect(median([1, 2, 3, 10])).toBe(2.5);
  });

  it("needs two orders for a gap between orders", () => {
    const day = (d: number) => new Date(Date.UTC(2026, 0, d));
    expect(typicalGapDays([day(1)])).toBeNull();
    expect(typicalGapDays([day(15), day(1), day(8)])).toBe(7);
  });

  it("disarms spreadsheet formulas and quotes separators in CSV", () => {
    expect(csvCell("=SUM(A1)")).toBe("'=SUM(A1)");
    expect(csvCell('a,"b"')).toBe('"a,""b"""');
    expect(csvCell(-3)).toBe("-3");
    expect(csvCell(null)).toBe("");
    expect(toCsv(["a", "b"], [[1, "x"]])).toBe("a,b\r\n1,x\r\n");
  });

  it("accepts only the offered periods", () => {
    expect(parsePeriod("7")).toBe(7);
    expect(parsePeriod("365")).toBe(30);
    expect(parsePeriod(undefined)).toBe(30);
  });

  it("stores searches trimmed, lower case and bounded", () => {
    expect(normalizeTerm("  Sulguni   CHEESE ")).toBe("sulguni cheese");
    expect(normalizeTerm("x".repeat(300))).toHaveLength(100);
  });

  it("names every event, and the privacy policy states the retention", () => {
    expect(Object.keys(en.admin.metrics.events).sort()).toEqual([...USAGE_EVENTS].sort());
    expect(JSON.stringify(en.legal.privacy)).toContain(`${USAGE_RETENTION_DAYS} days`);
  });
});
