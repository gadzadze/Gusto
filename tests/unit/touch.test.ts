import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");

describe("touch and text defaults", () => {
  it("removes the tap delay and the browser's own tap rectangle from controls", () => {
    expect(css).toContain("touch-action: manipulation");
    expect(css).toContain("-webkit-tap-highlight-color: transparent");
    // Pinch zoom must stay possible: never `touch-action: none` on the whole page.
    expect(css).not.toMatch(/touch-action:\s*none/);
  });

  it("balances headings", () => {
    expect(css).toMatch(/h1,\s*h2,\s*h3\s*\{\s*text-wrap:\s*balance;/);
  });
  it("keeps a held quantity button from opening the iPhone selection menu, and a hold never deletes a line", () => {
    const stepper = readFileSync(join(process.cwd(), "src/components/orders/quantity-stepper.tsx"), "utf8");
    expect(stepper).toContain("select-none");
    expect(stepper).toContain("[-webkit-touch-callout:none]");
    expect(stepper).toMatch(/if \(next === 0\) return false;/);
  });
});

describe("floating labels", () => {
  it("Field floats a real label over Input, Textarea and Select with CSS only", () => {
    const field = readFileSync("src/components/forms/field.tsx", "utf8");
    expect(field).toContain("<Label");
    expect(field).toContain("htmlFor={id}");
    expect(field).toContain(":not(:placeholder-shown)");
    expect(field).toContain("min-h-[3.25rem]");
    expect(field).toContain("[data-slot=select]");
  });
});
