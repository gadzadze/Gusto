import { expect, test } from "@playwright/test";

// The public landing page: short copy, real screens, both doors,
// and it works on a phone without sideways scrolling.

test("the landing page explains 202 and links to both doors", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("ზარებისა და ჩატების გარეშე");
  const join = page.getByRole("link", { name: "მოითხოვეთ გაწევრიანება" });
  await expect(join).toHaveCount(2);
  for (const link of await join.all()) await expect(link).toHaveAttribute("href", "/suppliers");
  await expect(page.getByRole("link", { name: "შესვლა" })).toHaveAttribute("href", "/start");
  for (const name of ["მომწოდებლებისთვის", "მყიდველებისთვის", "მოიწვიეთ ერთმანეთი", "ყველა კომპანიას ვამოწმებთ"]) {
    await expect(page.getByRole("heading", { level: 2, name })).toBeVisible();
  }
  // Only the standard hyphen: no em or en dashes anywhere in the copy.
  expect(await page.locator("body").innerText()).not.toMatch(/[–—]/);
});

test("choosing a step shows its screen, with the mouse and with the arrow keys", async ({ page }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const suppliers = page.locator("#suppliers");
  await suppliers.getByRole("tab", { name: /დაადასტურეთ შეკვეთა/ }).click();
  await expect(suppliers.getByRole("tab", { name: /დაადასტურეთ შეკვეთა/ })).toHaveAttribute("aria-selected", "true");
  await expect(suppliers.getByRole("tabpanel")).toHaveCount(1);
  await expect(suppliers.getByRole("tabpanel").getByRole("img", { name: /უარყოფა ან დადასტურება/ })).toBeVisible();

  await page.keyboard.press("ArrowDown");
  await expect(suppliers.getByRole("tab", { name: /დატვირთეთ სიით/ })).toBeFocused();
  await expect(suppliers.getByRole("tabpanel").getByRole("img", { name: /დატვირთვის სია/ })).toBeVisible();
});

test("every screen on the page loads, in both languages", async ({ page }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  for (const next of ["English", "ქართული"]) {
    const sources = await page.locator(".lp img").evaluateAll((all) => all.map((img) => img.getAttribute("src") ?? ""));
    expect(sources.filter((src) => src.startsWith(next === "English" ? "/landing/ka/" : "/landing/en/")).length).toBeGreaterThan(15);
    const answers = await Promise.all(sources.map(async (src) => `${(await page.request.get(src)).status()} ${src}`));
    expect(answers.filter((answer) => !answer.startsWith("200"))).toEqual([]);
    await page.getByRole("button", { name: next }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", next === "English" ? "en" : "ka");
  }
});

test("the landing page fits a phone and its controls are easy to tap", async ({ browser }) => {
  const page = await (await browser.newContext({ viewport: { width: 360, height: 740 } })).newPage();
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "მენიუ" }).click();
  for (const next of ["English", "ქართული"]) {
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
    const small = await page.locator(".lp a, .lp button").evaluateAll((all) => all.filter((el) => el.getBoundingClientRect().height < 44).map((el) => el.textContent));
    expect(small).toEqual([]);
    await page.getByRole("button", { name: next }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", next === "English" ? "en" : "ka");
  }
});

test("the header links lead to the sections, from a menu on a phone", async ({ browser }) => {
  for (const width of [1280, 360]) {
    const page = await (await browser.newContext({ viewport: { width, height: 740 }, reducedMotion: "reduce" })).newPage();
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    const nav = page.getByRole("navigation", { name: "გვერდის სექციები" });
    for (const [name, id] of [["მომწოდებლებისთვის", "suppliers"], ["მყიდველებისთვის", "buyers"], ["მოწვევა", "invite"], ["პარტნიორობა", "verify"]]) {
      await page.evaluate(() => window.scrollTo(0, 0));
      if (width < 1100) {
        await expect(nav).toBeHidden();
        await page.getByRole("button", { name: "მენიუ" }).click();
      }
      await nav.getByRole("link", { name }).click();
      await expect(page.locator(`#${id}`).getByRole("heading", { level: 2 })).toBeInViewport();
    }
  }
});
