import { expect, test } from "@playwright/test";
import { jump, watchConsole } from "./helpers";

test("flow 3: check refill, approve, Refill sent page, then ready for pickup", async ({ page }) => {
  const noErrors = watchConsole(page);
  await jump(page, "Home after onboarding");
  await page.getByRole("button", { name: "Check refill" }).click();

  const sheet = page.getByRole("dialog", { name: "Refilling Lisinopril" });
  await expect(sheet.getByText("Found it at Walgreens Folsom Blvd")).toBeVisible();
  await expect(sheet.getByText("2 refills left").first()).toBeVisible();
  await expect(sheet.getByText("Checked price and pickup time")).toBeVisible();
  await expect(sheet.getByText("$4.00", { exact: true })).toBeVisible();

  // Chips change the task
  await sheet.getByRole("button", { name: "Switch to a 90-day supply" }).click();
  await expect(sheet.getByText("$10.00", { exact: true })).toBeVisible();
  await sheet.getByRole("button", { name: "Back to a 30-day supply" }).click();
  await sheet.getByRole("radio", { name: /Delivery, arrives Thu/ }).check();
  await sheet.getByRole("radio", { name: /Pickup, ready Wed/ }).check();

  await expect(sheet.getByText("Tapping Approve sends it to Walgreens.")).toBeVisible();
  await sheet.getByRole("button", { name: "Approve refill" }).click();

  await expect(page).toHaveURL(/\/refill-sent/);
  await expect(page.getByRole("heading", { name: "Refill sent to Walgreens" })).toBeVisible();
  for (const s of ["Sent to Walgreens", "Being filled", "Ready for pickup"]) await expect(page.getByText(s, { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Done" }).click();

  await expect(page.getByText("Sent to Walgreens").first()).toBeVisible();
  await expect(page.getByText("Lisinopril refill sent to Walgreens")).toBeVisible();
  // The fake pharmacy fills it about 15 seconds later
  await expect(page.getByRole("heading", { name: "Ready at Walgreens Folsom Blvd" })).toBeVisible({ timeout: 25_000 });
  await expect(page.getByText("Lisinopril ready for pickup Wed")).toBeVisible();
  await expect(page.getByText("Ready for pickup Wed", { exact: true })).toBeVisible();

  await page.reload();
  await expect(page.getByRole("heading", { name: "Ready at Walgreens Folsom Blvd" })).toBeVisible();
  noErrors();
});
