import { expect, test } from "@playwright/test";
import { AGENT_TIMEOUT, agentAnswers, jump, watchConsole } from "./helpers";

test("flow 1, card path: Book, pick a time, Booked page, home updates", async ({ page }) => {
  const noErrors = watchConsole(page);
  await jump(page, "Home after onboarding");
  await page.getByRole("button", { name: "Book", exact: true }).click();

  const sheet = page.getByRole("dialog", { name: "Booking Dr. Lee" });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByText("Cardiology follow-up through Zocdoc")).toBeVisible();
  await expect(sheet.getByText("Searched Zocdoc")).toBeVisible();
  await expect(sheet.getByText("Matched your calendar")).toBeVisible();

  // No time is recommended: nothing is selected until Lucia picks one
  await expect(sheet.getByRole("radio")).toHaveCount(3);
  await expect(sheet.getByRole("button", { name: "Pick a time" })).toBeDisabled();
  await expect(sheet.getByText("Tapping Book is your approval. Nothing is booked until you do.")).toBeVisible();

  // "Mornings only" re-filters the slots
  await sheet.getByRole("button", { name: "Mornings only" }).click();
  await expect(sheet.getByRole("radio")).toHaveCount(2);
  await sheet.getByRole("button", { name: "Mornings only" }).click();

  await sheet.getByRole("radio", { name: /Thu, Dec 3 at 10:00 AM/ }).check();
  await sheet.getByRole("button", { name: "Book Thu 10 AM" }).click();

  await expect(page).toHaveURL(/\/booked/);
  await expect(page.getByRole("heading", { name: "Booked with Dr. Lee" })).toBeVisible();
  await expect(page.getByText("Added to your calendar")).toBeVisible();
  await expect(page.getByText("Heart rate trend attached to the visit")).toBeVisible();
  await page.getByRole("button", { name: "Done" }).click();

  await expect(page.getByRole("status").filter({ hasText: "Dr. Lee is booked for Thu 10 AM" })).toBeVisible();
  await expect(page.getByText("Brief Wed")).toBeVisible();
  await page.getByRole("button", { name: /What CareAgent did/ }).click();
  await expect(page.getByText(/Booked Dr. Lee for Thu, Dec 3/)).toBeVisible();
  await expect(page.getByText(/you approved/).first()).toBeVisible();

  await page.reload();
  await expect(page.getByText("Dr. Lee is booked for Thu 10 AM")).toBeVisible();
  noErrors();
});

test("flow 1, chart path: heart rate chart, month view, then find a time in the same sheet", async ({ page }) => {
  const noErrors = watchConsole(page);
  await jump(page, "Home after onboarding");
  await page.getByRole("button", { name: "Ask about resting heart rate" }).click();

  const sheet = page.getByRole("dialog");
  await expect(sheet.getByText("Last 14 days")).toBeVisible();
  await expect(sheet.getByText(/not a doctor/)).toBeVisible();
  // The agent answers "Why is this flagged?" on its own, then the chip asks a second question
  await expect(agentAnswers(sheet)).toHaveCount(1, { timeout: AGENT_TIMEOUT });
  await sheet.getByRole("button", { name: "What should I ask Dr. Lee?" }).click();
  await expect(agentAnswers(sheet)).toHaveCount(2, { timeout: AGENT_TIMEOUT });
  await expect(sheet.getByRole("alert")).toHaveCount(0);

  await sheet.getByRole("button", { name: "Show me the month" }).click();
  await expect(sheet.getByText("30-day avg")).toBeVisible();
  await expect(sheet.getByText("Days at 70+")).toBeVisible();
  await sheet.getByRole("button", { name: "Find a time with Dr. Lee" }).click();

  await expect(page.getByRole("dialog", { name: "Booking Dr. Lee" })).toBeVisible();
  await page.getByRole("radio", { name: /Fri, Dec 4 at 8:30 AM/ }).check();
  await page.getByRole("button", { name: "Book Fri 8:30 AM" }).click();
  await expect(page.getByRole("heading", { name: "Booked with Dr. Lee" })).toBeVisible();
  noErrors();
});

test("flow 1: closing the sheet mid-search keeps the task running, and its result lands in Needs you", async ({ page }) => {
  const noErrors = watchConsole(page);
  await jump(page, "Home after onboarding");
  await page.getByRole("button", { name: "Book", exact: true }).click();
  await page.getByRole("dialog", { name: "Booking Dr. Lee" }).getByRole("button", { name: "Close" }).click();
  await expect(page.getByText("Finding times with Dr. Lee")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Times with Dr. Lee" })).toBeVisible({ timeout: 10_000 });
  await page.getByRole("button", { name: "See times" }).click();
  await expect(page.getByRole("dialog", { name: "Booking Dr. Lee" }).getByRole("radio")).toHaveCount(3);
  noErrors();
});
