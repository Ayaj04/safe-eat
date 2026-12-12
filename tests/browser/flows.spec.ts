import { test, expect } from "@playwright/test";
test("signed-in offline queue reconciles and OCR remains reviewable", async ({
  page,
  context,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page
    .getByRole("textbox", { name: "Email", exact: true })
    .fill(`offline-${Date.now()}@example.test`);
  await page
    .getByLabel("Password · at least 12 characters")
    .fill("correct horse battery");
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await page.getByRole("button", { name: "Edit my profile" }).click();
  await page.getByRole("checkbox", { name: "Milk", exact: true }).click();
  await page.getByRole("button", { name: "Save my profile" }).click();
  await expect(
    page.getByText("Your profile and history are up to date.", {
      exact: false,
    }),
  ).toBeVisible();
  await context.setOffline(true);
  await page.getByRole("tab", { name: "Home", exact: true }).click();
  await page
    .getByRole("button", { name: "Enter ingredients", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "Name for this check" })
    .fill("Queued offline check");
  await page
    .getByRole("textbox", { name: "Complete ingredient text" })
    .fill("rice. May contain milk.");
  await page
    .getByRole("checkbox", {
      name: "I included the complete ingredient list and warnings",
    })
    .click();
  await page
    .getByRole("checkbox", {
      name: "I checked this text against the physical package",
    })
    .click();
  await page.getByRole("button", { name: "Analyze with my profile" }).click();
  await expect(page.getByText("△ Caution", { exact: true })).toBeVisible();
  await expect(page.getByText(/Waiting to sync/)).toBeVisible();
  await context.setOffline(false);
  await page.getByRole("tab", { name: "Settings", exact: true }).click();
  await expect(page.getByRole("button", { name: "Sync now" })).toBeEnabled();
  await page.getByRole("button", { name: "Sync now" }).click();
  await expect(page.getByText(/0 checks waiting to sync/)).toBeVisible();
  await page.getByRole("tab", { name: "History", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Open Queued offline check, Caution" }),
  ).toHaveCount(1);
  await page.getByRole("tab", { name: "Home", exact: true }).click();
  await page
    .getByRole("button", { name: "Read a food label", exact: true })
    .click();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Choose from gallery" }).click();
  await (
    await chooser
  ).setFiles({
    name: "synthetic-label.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aCfoAAAAASUVORK5CYII=",
      "base64",
    ),
  });
  await page
    .getByRole("checkbox", {
      name: "Send this label image to Google Vision for text extraction",
    })
    .click();
  await expect(
    page.getByRole("button", { name: "Extract label text" }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "Extract label text" }).click();
  await expect(
    page.getByText("Read. Correct. Confirm.", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("textbox", { name: "Complete ingredient text" }),
  ).toHaveValue("rice, whey powder");
  await page
    .getByRole("textbox", { name: "Complete ingredient text" })
    .fill("rice, milk powder");
  await expect(page.getByText("Your changes", { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});
test("offline manual flow, profile change, history and responsive layout", async ({
  page,
  context,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page
    .getByRole("button", { name: "Try offline on this device" })
    .click();
  await page.getByRole("button", { name: "Edit my profile" }).click();
  await page.getByRole("checkbox", { name: "Milk", exact: true }).click();
  await page.getByRole("button", { name: "Save my profile" }).click();
  await page.getByRole("tab", { name: "Home", exact: true }).click();
  await page.screenshot({
    path: "screenshots/home-browser.png",
    fullPage: true,
  });
  await context.setOffline(true);
  await page
    .getByRole("button", { name: "Enter ingredients", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "Name for this check" })
    .fill("Offline milk check");
  await page
    .getByRole("textbox", { name: "Complete ingredient text" })
    .fill("rice, whey powder");
  await page
    .getByRole("checkbox", {
      name: "I included the complete ingredient list and warnings",
    })
    .click();
  await page
    .getByRole("checkbox", {
      name: "I checked this text against the physical package",
    })
    .click();
  await page.getByRole("button", { name: "Analyze with my profile" }).click();
  await expect(page.getByText("! Danger", { exact: true })).toBeVisible();
  await expect(
    page.getByText("whey matches your milk allergy.", { exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: "screenshots/result-browser.png",
    fullPage: true,
  });
  await page.getByRole("tab", { name: "History", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Open Offline milk check, Danger" }),
  ).toHaveCount(1);
  await page
    .getByRole("button", { name: "Open Offline milk check, Danger" })
    .click();
  await page.getByRole("tab", { name: "History", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Open Offline milk check, Danger" }),
  ).toHaveCount(1);
  await page.getByRole("tab", { name: "Profile", exact: true }).click();
  await page.getByRole("checkbox", { name: "Milk", exact: true }).click();
  await page.getByRole("checkbox", { name: "Peanut", exact: true }).click();
  await page.getByRole("button", { name: "Save my profile" }).click();
  await page.getByRole("tab", { name: "History", exact: true }).click();
  await page
    .getByRole("button", { name: "Open Offline milk check, Danger" })
    .click();
  await expect(
    page.getByText("Your profile has changed", { exact: true }),
  ).toBeVisible();
  for (const width of [320, 768, 1024]) {
    await page.setViewportSize({ width, height: 844 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  }
  await context.setOffline(false);
  expect(errors).toEqual([]);
});
test("fixture account, explicit product search, sync, chat and deletion", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => void d.accept());
  await page.goto("/");
  await page
    .getByRole("textbox", { name: "Email", exact: true })
    .fill(`browser-${Date.now()}@example.test`);
  await page
    .getByLabel("Password · at least 12 characters")
    .fill("correct horse battery");
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await page.getByRole("button", { name: "Edit my profile" }).click();
  await page.getByRole("checkbox", { name: "Milk", exact: true }).click();
  await page.getByRole("button", { name: "Save my profile" }).click();
  await page.getByRole("tab", { name: "Home", exact: true }).click();
  await page
    .getByRole("button", { name: "Find a packaged product", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "Product name or brand" })
    .fill("biscuits");
  await page
    .getByRole("button", { name: "Search products", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Preview product", exact: true })
    .first()
    .click();
  await page
    .getByRole("button", { name: "Review ingredients & analyze" })
    .click();
  await page
    .getByRole("checkbox", {
      name: "I included the complete ingredient list and warnings",
    })
    .click();
  await page
    .getByRole("checkbox", {
      name: "I checked this text against the physical package",
    })
    .click();
  await page.getByRole("button", { name: "Analyze with my profile" }).click();
  await expect(page.getByText("! Danger", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Ask about this result" }).click();
  await page
    .getByRole("checkbox", {
      name: "Share this question, label evidence, nutrition, and chosen restrictions with Anthropic",
    })
    .click();
  await page
    .getByRole("textbox", { name: "Question about this result" })
    .fill("Which ingredient caused the result?");
  await expect(
    page.getByRole("button", { name: "Ask assistant", exact: true }),
  ).toBeEnabled();
  await page
    .getByRole("button", { name: "Ask assistant", exact: true })
    .click();
  await expect(
    page.getByText("SYNTHETIC DEVELOPMENT FIXTURE", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Delete conversation", exact: true })
    .click();
  await expect(
    page.getByText("SYNTHETIC DEVELOPMENT FIXTURE", { exact: true }),
  ).toHaveCount(0);
  await page.getByRole("tab", { name: "Settings", exact: true }).click();
  await page
    .getByRole("button", { name: "Delete my account and server data" })
    .click();
  await expect(
    page.getByRole("button", { name: "Create account", exact: true }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
