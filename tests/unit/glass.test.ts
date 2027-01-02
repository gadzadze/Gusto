import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync("src/app/globals.css", "utf8");

describe("soft glass", () => {
  it("has a pane with an edge, a soft shadow and a light blur, and no gradient", () => {
    const pane = css.match(/\.glass\s*\{([\s\S]*?)\n\s*\}/)![1];
    expect(pane).toContain("backdrop-filter");
    expect(pane).toContain("var(--glass-line)");
    expect(pane).toContain("var(--glass-shadow)");
    expect(pane).not.toMatch(/gradient/);
  });

  it("has a light gray page with white panes in light, and an exactly black page in dark", () => {
    expect(css).toMatch(/:root\s*\{[\s\S]*?--surface:\s*#f0f1f4;/);
    expect(css).toMatch(/:root\s*\{[\s\S]*?--glass:\s*#ffffff;/);
    expect(css).toMatch(/:root\[data-theme="dark"\]\s*\{[\s\S]*?--surface:\s*#000000;/);
  });

  it("falls back to a solid card where transparency is reduced or backdrop blur is missing", () => {
    expect(css).toContain("prefers-reduced-transparency: reduce");
    expect(css).toMatch(/@supports not \(\(backdrop-filter/);
  });

  it("keeps the strong pane (bottom bar, assistant dock) solid, so page text never shows through it", () => {
    expect(css).toMatch(/:root\s*\{[\s\S]*?--glass-strong:\s*#[0-9a-f]{6};/i);
    expect(css).toMatch(/:root\[data-theme="dark"\]\s*\{[\s\S]*?--glass-strong:\s*#[0-9a-f]{6};/i);
  });

  it("is in the squircle list, inside the @supports block", () => {
    const block = css.match(/@supports \(corner-shape: squircle\)\s*\{([\s\S]*?)\n\}/)![1];
    expect(block).toContain(".glass");
  });
});

describe("scrollbars", () => {
  it("are thin and grey in both themes, never burgundy", () => {
    expect(css).toMatch(/scrollbar-width:\s*thin/);
    expect(css).toMatch(/scrollbar-color:\s*var\(--scroll-thumb\)\s*transparent/);
    expect(css).toMatch(/:root\[data-theme="dark"\]\s*\{\s*--scroll-thumb:/);
    expect(css).not.toMatch(/--scroll-thumb[a-z-]*:\s*(#7a1f2b|#d46a7c)/i);
  });
});
