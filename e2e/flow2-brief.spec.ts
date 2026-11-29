import { expect, test } from "@playwright/test";
import { jump, watchConsole } from "./helpers";

test("flow 2: review the brief, mark ready, share it, then the post-visit notification and notes", async ({ page }) => {
  const noErrors = watchConsole(page);
  await page.addInitScript(() => { window.print = () => { (window as unknown as { __printed: boolean }).__printed = true; }; });
  await jump(page, "Brief ready card");

  await expect(page.getByRole("heading", { name: "Dr. Lee brief is ready" })).toBeVisible();
  await page.getByRole("button", { name: "Review brief" }).first().click();
  await expect(page.getByRole("heading", { name: "Brief for Dr. Lee" })).toBeVisible();
  await expect(page.getByText("What could be raising his resting heart rate?")).toBeVisible();
  await page.getByLabel("Add your own question").fill("Is it safe for him to keep walking every day?");
  await page.getByRole("button", { name: "Add" }).click();
  await page.getByRole("button", { name: "Mark ready" }).click();

  await expect(page.getByRole("heading", { name: "Brief is ready" })).toBeVisible();
  await expect(page.getByText(/4 questions/)).toBeVisible();

  // Share: each choice is the approval
  await page.getByRole("button", { name: "Share the brief" }).click();
  const share = page.getByRole("dialog", { name: "Share the brief" });
  await expect(share.getByText("Tapping a choice is your approval to share it.")).toBeVisible();
  const download = page.waitForEvent("download");
  await share.getByRole("button", { name: /Save PDF/ }).click();
  const pdf = await download;
  expect(pdf.suggestedFilename()).toMatch(/\.pdf$/);
  await page.getByRole("button", { name: "Share the brief" }).click();
  await page.getByRole("dialog", { name: "Share the brief" }).getByRole("button", { name: /Text to Dad/ }).click();
  await expect(page.getByText(/Shared: saved as PDF, texted to Dad/)).toBeVisible();
  await page.getByRole("button", { name: "Share the brief" }).click();
  await page.getByRole("dialog", { name: "Share the brief" }).getByRole("button", { name: /Print/ }).click();
  await expect(page).toHaveURL(/\/brief\/show\?print=1/);
  await expect.poll(() => page.evaluate(() => (window as unknown as { __printed?: boolean }).__printed)).toBe(true);

  // Show at the visit
  await page.goto("/brief/show");
  await expect(page.getByRole("heading", { name: "For Dr. Marcus Lee" })).toBeVisible();
  await expect(page.getByText("Is it safe for him to keep walking every day?")).toBeVisible();

  // 15 minutes after the visit: the notification (fired from the demo panel) opens the notes
  await page.goto("/?demo");
  await page.getByRole("dialog", { name: "Demo panel" }).getByRole("button", { name: "Fire post-visit notification" }).click();
  const banner = page.getByRole("button", { name: /How did Dr. Lee's visit go\?/ });
  await expect(banner).toBeVisible();
  await banner.click();
  await expect(page).toHaveURL(/\/visit-notes/);
  await expect(page.getByLabel("Your notes")).toBeVisible();
  await page.getByRole("button", { name: "Save notes" }).click();

  await expect(page).toHaveURL("/");
  await expect(page.getByText("Metoprolol 25 mg")).toBeVisible();
  await page.getByRole("button", { name: /What CareAgent did/ }).click();
  await expect(page.getByText("Saved notes from Dr. Lee's visit")).toBeVisible();
  await expect(page.getByText("Saved the brief as a PDF")).toBeVisible();
  noErrors();
});
