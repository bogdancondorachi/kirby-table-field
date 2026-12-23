import { Buffer } from "node:buffer";
import { readFile } from "node:fs/promises";
import { test as base, expect } from "@playwright/test";
import setup from "./setup.js";

const test = base.extend({
  isolatedSite: [
    async ({ page, baseURL }, use) => {
      const teardown = await setup();
      try {
        await page.route("**/*", (route) => {
          return new URL(route.request().url()).origin === baseURL
            ? route.continue()
            : route.abort();
        });
        await use();
      } finally {
        await teardown();
      }
    },
    { auto: true },
  ],
});

async function waitForSortable(page, selector) {
  // Kirby initializes each draggable asynchronously after loading Sortable.
  await page.waitForFunction(async (selector) => {
    const element = document.querySelector(selector);
    const resource = performance.getEntriesByType("resource").find(entry => new URL(entry.name).pathname.endsWith("/sortable.min.js"));

    if (!element || !resource) {
      return false;
    }

    const { default: Sortable } = await import(resource.name);
    return Boolean(Sortable.get(element));
  }, selector);
}

test("saves table edits across a Panel reload", async ({ page }) => {
  await page.goto("/panel/pages/example");

  const field = page.locator(".k-table-field");
  const header = field.locator("thead input").first();
  const cell = field.locator("tbody .k-table-cell [contenteditable=true]").first();

  await expect(header).toHaveValue("Name");
  await expect(cell).toContainText("First");
  await header.fill("Updated name");
  await cell.fill("Updated value");

  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
  await page.reload();

  await expect(header).toHaveValue("Updated name");
  await expect(cell).toContainText("Updated value");
});

test("opens and closes table options with the keyboard", async ({ page }) => {
  await page.goto("/panel/pages/example");

  const field = page.locator(".k-table-field");
  const options = field.locator(".k-button-group").getByRole("button", { name: "Options", exact: true });
  const menu = page.locator("dialog.k-dropdown-content").filter({ hasText: "Import CSV" });

  await field.getByRole("button", { name: "Column", exact: true }).focus();
  await page.keyboard.press("Tab");
  await expect(options).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
});

test("moves a column and its cells across a Panel reload", async ({ page }) => {
  await page.goto("/panel/pages/example");

  const field = page.locator(".k-table-field");
  const headers = field.locator("thead .k-table-header");
  const headerInputs = headers.locator("input");
  const rows = field.locator("tbody tr");
  const firstRow = rows.nth(0).locator(".k-table-cell [contenteditable=true]");
  const secondRow = rows.nth(1).locator(".k-table-cell [contenteditable=true]");

  await expect(headerInputs.nth(0)).toHaveValue("Name");
  await expect(headerInputs.nth(1)).toHaveValue("Description");
  await expect(firstRow).toHaveText(["First", "Details"]);
  await expect(secondRow).toHaveText(["Second", "More details"]);

  await waitForSortable(page, ".k-table-field thead tr.k-draggable");
  const handle = headers.nth(0).locator(".k-table-sort-handle");
  await headers.nth(0).hover();
  const start = await handle.boundingBox();
  const target = await headers.nth(1).boundingBox();
  expect(start).not.toBeNull();
  expect(target).not.toBeNull();

  const startX = start.x + start.width / 2;
  const startY = start.y + start.height / 2;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + 15, startY, { steps: 5 });
  await expect(field.locator(".k-table-column-ghost-outline")).toBeVisible();
  await page.mouse.move(target.x + target.width * 0.8, startY, { steps: 20 });
  await page.mouse.up();

  await expect(headerInputs.nth(0)).toHaveValue("Description");
  await expect(headerInputs.nth(1)).toHaveValue("Name");
  await expect(firstRow).toHaveText(["Details", "First"]);
  await expect(secondRow).toHaveText(["More details", "Second"]);

  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
  await page.reload();

  await expect(headerInputs.nth(0)).toHaveValue("Description");
  await expect(headerInputs.nth(1)).toHaveValue("Name");
  await expect(firstRow).toHaveText(["Details", "First"]);
  await expect(secondRow).toHaveText(["More details", "Second"]);
});

test("moves a row across a Panel reload", async ({ page }) => {
  await page.goto("/panel/pages/example");

  const field = page.locator(".k-table-field");
  const headers = field.locator("thead .k-table-header input");
  const rows = field.locator("tbody tr");
  const firstRow = rows.nth(0).locator(".k-table-cell [contenteditable=true]");
  const secondRow = rows.nth(1).locator(".k-table-cell [contenteditable=true]");

  await expect(rows).toHaveCount(2);
  await expect(headers.nth(0)).toHaveValue("Name");
  await expect(headers.nth(1)).toHaveValue("Description");
  await expect(firstRow).toHaveText(["First", "Details"]);
  await expect(secondRow).toHaveText(["Second", "More details"]);

  await waitForSortable(page, ".k-table-field tbody.k-draggable");
  const handle = rows.nth(0).locator(".k-table-sort-handle");
  await rows.nth(0).hover();
  const start = await handle.boundingBox();
  const target = await rows.nth(1).boundingBox();
  expect(start).not.toBeNull();
  expect(target).not.toBeNull();

  const startX = start.x + start.width / 2;
  const startY = start.y + start.height / 2;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX, startY + 15, { steps: 5 });
  await expect(field.locator(".k-table-row-ghost-outline")).toBeVisible();
  await page.mouse.move(startX, target.y + target.height * 0.8, { steps: 20 });
  await page.mouse.up();

  await expect(firstRow).toHaveText(["Second", "More details"]);
  await expect(secondRow).toHaveText(["First", "Details"]);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
  await page.reload();

  await expect(headers.nth(0)).toHaveValue("Name");
  await expect(headers.nth(1)).toHaveValue("Description");
  await expect(firstRow).toHaveText(["Second", "More details"]);
  await expect(secondRow).toHaveText(["First", "Details"]);
});

test("imports and exports CSV across a Panel reload", async ({ page }) => {
  await page.goto("/panel/pages/example");

  const field = page.locator(".k-table-field");
  const options = field.locator(".k-button-group").getByRole("button", { name: "Options", exact: true });
  const headers = field.locator("thead .k-table-header input");
  const rows = field.locator("tbody tr");
  const firstRow = rows.nth(0).locator(".k-table-cell [contenteditable=true]");
  const secondRow = rows.nth(1).locator(".k-table-cell [contenteditable=true]");

  await options.click();
  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    page.getByText("Import CSV", { exact: true }).click(),
  ]);
  await chooser.setFiles({
    name: "import.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("Product;Notes\r\n\"Alpha; beta\";\"Quote \"\"yes\"\"\"\r\nGamma;Plain", "utf8"),
  });

  const dialog = page.locator("form.k-dialog").filter({ hasText: "Importing this CSV file will replace all existing table contents." });
  await dialog.getByRole("button", { name: "Import CSV", exact: true }).click();
  await expect(headers.nth(0)).toHaveValue("Product");
  await expect(headers.nth(1)).toHaveValue("Notes");
  await expect(rows).toHaveCount(2);
  await expect(firstRow).toHaveText(["Alpha; beta", "Quote \"yes\""]);
  await expect(secondRow).toHaveText(["Gamma", "Plain"]);

  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
  await page.reload();

  await expect(headers.nth(0)).toHaveValue("Product");
  await expect(headers.nth(1)).toHaveValue("Notes");
  await expect(firstRow).toHaveText(["Alpha; beta", "Quote \"yes\""]);
  await expect(secondRow).toHaveText(["Gamma", "Plain"]);

  await options.click();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByText("Export CSV", { exact: true }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("table.csv");
  const path = await download.path();
  expect(path).not.toBeNull();
  expect(await readFile(path)).toEqual(Buffer.from(
    "\uFEFFProduct,Notes\r\nAlpha; beta,\"Quote \"\"yes\"\"\"\r\nGamma,Plain",
    "utf8",
  ));
});
