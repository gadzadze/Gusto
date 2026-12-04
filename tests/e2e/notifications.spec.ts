import { expect, test } from "@playwright/test";
import "../../scripts/load-env";
import { signInAsNewUser } from "./auth-helpers";
import {
  acceptInviteAsNewBuyer,
  adminWithCategory,
  approveSupplier,
  createProduct,
  inviteCustomer,
  onboardSupplier,
} from "./flows";

test("buyer submits → supplier sees an unread notification and opens the order from it; buyer hears back", async ({ browser }) => {
  test.setTimeout(180_000);
  const suffix = Date.now().toString(36);
  const category = `[E2E] პროდუქტები ${suffix}`;
  const supplierName = `[E2E] Notify Wholesale ${suffix}`;
  const buyerName = `[E2E] Notify Restaurant ${suffix}`;

  const admin = await adminWithCategory(browser, category);
  const supplier = await (await browser.newContext()).newPage();
  await signInAsNewUser(supplier, "notify-supplier");
  await onboardSupplier(supplier, supplierName);
  await approveSupplier(admin, supplierName);
  await createProduct(supplier, { name: "ყველი სულგუნი", category, price: "18,50", unit: "kg" });
  const invitePath = await inviteCustomer(supplier, buyerName);

  const buyer = await (await browser.newContext()).newPage();
  await signInAsNewUser(buyer, "notify-buyer");
  await acceptInviteAsNewBuyer(buyer, invitePath);
  await buyer.waitForLoadState("networkidle");

  // Nothing yet for the supplier.
  // (A buyer joining from the invitation already told the supplier once, so count from what is there.)
  await supplier.goto("/supplier");
  const bell = supplier.getByRole("link", { name: /^შეტყობინებები/ });
  await expect(bell).toBeVisible();
  const before = Number(/წაუკითხავი: (\d+)/.exec((await bell.getAttribute("aria-label")) ?? "")?.[1] ?? 0);

  await buyer.getByRole("button", { name: "დამატება: ყველი სულგუნი" }).click();
  await expect(buyer.getByRole("button", { name: "რაოდენობის გაზრდა: ყველი სულგუნი" })).toBeVisible();
  await buyer.getByRole("link", { name: /შეკვეთის გაფორმება/ }).click();
  await buyer.waitForLoadState("networkidle");
  await buyer.getByRole("button", { name: "შეკვეთის გაგზავნა" }).click();
  await expect(buyer).toHaveURL(/\/buyer\/orders\/[0-9a-f-]{36}\?placed=1$/);
  const number = (await buyer.getByRole("heading", { level: 1 }).textContent())!.match(/\d{6}-(\d+)/)![1];
  const buyerOrderUrl = new URL(buyer.url()).pathname;

  // WhatsApp is a link the buyer sends themselves, never a delivered state.
  const whatsapp = buyer.getByRole("link", { name: "შეკვეთის გაგზავნა WhatsApp-ით" });
  await expect(whatsapp).toBeVisible();
  const href = (await whatsapp.getAttribute("href"))!;
  expect(href).toMatch(/^https:\/\/wa\.me\/\d+\?text=/);
  expect(decodeURIComponent(href)).toContain(`-${number}`);
  expect(decodeURIComponent(href)).toContain(`/o/${number}`);
  await expect(buyer.getByText("გაგზავნას თქვენ აჭერთ")).toBeVisible();

  // The supplier's bell shows one more unread; the list has it, unread, and opens the order.
  await supplier.goto("/supplier");
  const withOrder = `შეტყობინებები, წაუკითხავი: ${before + 1}`;
  await expect(supplier.getByRole("link", { name: withOrder })).toBeVisible();
  await supplier.getByRole("link", { name: withOrder }).click();
  await expect(supplier).toHaveURL(/\/supplier\/notifications$/);
  await supplier.waitForLoadState("networkidle");
  const row = supplier.getByRole("button", { name: new RegExp(`ახალი შეკვეთა \\d{6}-${number}`) });
  await expect(row).toBeVisible();
  await expect(row).toContainText(buyerName);
  await row.click();
  await expect(supplier).toHaveURL(/\/supplier\/orders\/[0-9a-f-]{36}$/);
  await expect(supplier.getByRole("heading", { level: 1 })).toContainText(`-${number}`);

  // Read now: the count is gone.
  await supplier.goto("/supplier");
  await expect(supplier.getByRole("link", { name: before === 0 ? "შეტყობინებები" : `შეტყობინებები, წაუკითხავი: ${before}`, exact: true })).toBeVisible();

  // Supplier confirms; the buyer is notified and the WhatsApp button for the buyer appears.
  await supplier.goto(`/o/${number}`);
  await supplier.waitForLoadState("networkidle");
  await supplier.getByRole("button", { name: "დადასტურება" }).click();
  await supplier.getByRole("button", { name: "დადასტურება" }).click();
  await expect(supplier.getByRole("link", { name: "მყიდველისთვის WhatsApp-ით შეტყობინება" })).toBeVisible();

  await buyer.goto(buyerOrderUrl);
  await expect(buyer.getByRole("link", { name: "შეტყობინებები, წაუკითხავი: 1" })).toBeVisible();
  await buyer.goto("/buyer/notifications");
  await expect(buyer.getByRole("button", { name: new RegExp(`შეკვეთა \\d{6}-${number} დადასტურდა`) })).toBeVisible();
  await buyer.getByRole("button", { name: "ყველას წაკითხულად მონიშვნა" }).click();
  await expect(buyer.getByRole("link", { name: /წაუკითხავი/ })).toHaveCount(0);

  // Email preferences can be changed.
  await buyer.waitForLoadState("networkidle");
  await buyer.getByRole("checkbox", { name: "ახალი შეკვეთები" }).uncheck();
  await buyer.getByRole("button", { name: "შენახვა" }).click();
  await expect(buyer.getByText("შენახულია")).toBeVisible();
  await buyer.reload();
  await expect(buyer.getByRole("checkbox", { name: "ახალი შეკვეთები" })).not.toBeChecked();
});

test("the cron drain endpoint rejects callers without the secret", async ({ request }) => {
  const response = await request.post("/api/cron/notifications");
  expect(response.status()).toBe(401);
});
