import { afterEach, describe, expect, it, vi } from "vitest";
import { forEdition } from "@/components/legal/legal-document";
import en from "../../messages/en.json";
import ka from "../../messages/ka.json";

vi.mock("server-only", () => ({}));

afterEach(() => vi.unstubAllEnvs());

const items = (legal: typeof en.legal) => legal.privacy.sections.flatMap((s) => s.items ?? []);

describe("editions", () => {
  it("waybill is off unless WAYBILL_ENABLED=1", async () => {
    const { waybillEnabled } = await import("@/server/features");
    vi.stubEnv("WAYBILL_ENABLED", "");
    expect(waybillEnabled()).toBe(false);
    vi.stubEnv("WAYBILL_ENABLED", "1");
    expect(waybillEnabled()).toBe(true);
  });

  it("the client edition's privacy text does not mention Google (Gemini) in either language", () => {
    for (const legal of [en.legal, ka.legal]) {
      expect(items(forEdition(legal, false)).some((i) => i.includes("(Gemini)"))).toBe(false);
      expect(items(forEdition(legal, true)).some((i) => i.includes("(Gemini)"))).toBe(true);
    }
  });
});
