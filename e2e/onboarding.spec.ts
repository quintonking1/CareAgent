import { expect, test } from "@playwright/test";
import { PNG, watchConsole } from "./helpers";

test("onboarding: 8 steps from a fresh install to the home", async ({ page }) => {
  const noErrors = watchConsole(page);
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await page.goto("/");
  await expect(page).toHaveURL(/\/onboarding\/1/);
  const progress = page.getByRole("progressbar", { name: "Setup progress" });
  await expect(progress).toHaveAttribute("aria-valuenow", "1");

  // 1 Welcome
  await expect(page.getByRole("heading", { name: "Let's set up CareAgent for your loved one." })).toBeVisible();
  await page.getByLabel("Who do you care for?").fill("Dad");
  await page.getByLabel("Their phone number").fill("(555) 010-0142");
  await page.getByRole("button", { name: "Continue" }).click();

  // 2 Ask Dad to share: consent is mocked as accepted after a moment
  await expect(page.getByRole("heading", { name: "Ask Dad to share" })).toBeVisible();
  await page.getByRole("button", { name: "Text Dad the link" }).click();
  await page.getByRole("button", { name: "Continue" }).click({ timeout: 10_000 });

  // 3 Connect his care: insurance card photo, Zocdoc, then pharmacy (step 4)
  await expect(page.getByRole("heading", { name: "Connect Dad's care" })).toBeVisible();
  await page.getByRole("button", { name: "Add card" }).click();
  await page.getByLabel("Choose a photo").setInputFiles({ name: "card.png", mimeType: "image/png", buffer: PNG });
  await expect(page.getByLabel("Plan")).toHaveValue("Blue Shield PPO");
  await page.getByRole("button", { name: "Save" }).click();
  await page.getByRole("button", { name: "Connect" }).click();
  await page.getByRole("button", { name: "Choose" }).click();

  // 4 Choose his pharmacy
  await expect(page).toHaveURL(/\/onboarding\/4/);
  await expect(page.getByText("Only Walgreens works with CareAgent for now.")).toBeVisible();
  await page.getByRole("radio", { name: /Walgreens J Street/ }).check();
  await expect(page.getByRole("button", { name: "Use J Street" })).toBeVisible();
  await page.getByRole("radio", { name: /Walgreens Folsom Blvd/ }).check();
  await page.getByRole("button", { name: "Use Folsom Blvd" }).click();
  await expect(page).toHaveURL(/\/onboarding\/3/);
  await expect(page.getByText("Walgreens Folsom Blvd")).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();

  // 5 Scan a pill bottle (no camera in headless Chromium, so the upload fallback)
  await expect(page.getByRole("heading", { name: "Scan a pill bottle" })).toBeVisible();
  await page.getByLabel("Choose a photo").setInputFiles({ name: "bottle.png", mimeType: "image/png", buffer: PNG });

  // 6 Is this right? Edit a field before saving
  await expect(page.getByRole("heading", { name: "Is this right?" })).toBeVisible();
  for (const v of ["Lisinopril", "10 mg", "4471", "Walgreens Folsom Blvd", "Dr. Anita Patel", "Oct 29"]) await expect(page.getByText(v, { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Edit directions" }).click();
  await page.getByLabel("Directions").fill("Take 1 tablet by mouth every morning");
  await page.getByRole("button", { name: "I'll add the rest later" }).click();

  // 7 Records (optional)
  await expect(page.getByRole("heading", { name: "Add his medical records" })).toBeVisible();
  await page.getByRole("button", { name: "Connect Dad's health records" }).click();
  await expect(page.getByText(/2 visit notes, 3 labs/)).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();

  // 8 All set
  await expect(page.getByRole("heading", { name: "You're all set, Lucia" })).toBeVisible();
  await expect(page.getByText("1 medication: Lisinopril")).toBeVisible();
  await page.getByRole("button", { name: "Go to home" }).click();

  await expect(page).toHaveURL("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Lucia.");
  await expect(page.getByRole("heading", { name: "Book a follow-up with Dr. Lee?" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "5 days of Lisinopril left" })).toBeVisible();

  // A refresh keeps it
  await page.reload();
  await expect(page.getByRole("heading", { name: "5 days of Lisinopril left" })).toBeVisible();
  noErrors();
});
