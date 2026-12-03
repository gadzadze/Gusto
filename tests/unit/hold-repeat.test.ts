import { describe, expect, it } from "vitest";
import { HOLD_DELAY_MS, repeatInterval } from "@/lib/hold-repeat";

describe("press and hold", () => {
  it("waits before it starts repeating, so a normal tap never does", () => {
    expect(HOLD_DELAY_MS).toBeGreaterThanOrEqual(350);
  });
  it("speeds up and then stays at a speed a screen can follow", () => {
    expect(repeatInterval(0)).toBeGreaterThan(repeatInterval(5));
    expect(repeatInterval(5)).toBeGreaterThan(repeatInterval(20));
    expect(repeatInterval(200)).toBe(repeatInterval(1000));
    expect(repeatInterval(1000)).toBeGreaterThanOrEqual(40);
  });
});
