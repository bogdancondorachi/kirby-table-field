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
    const sortable = Sortable.get(element);
    return Boolean(sortable && sortable.option("disabled") === false);
  }, selector);
}

async function moveWithKeyboard(page, toggle, action, disabledAction) {
  await toggle.focus();
  await expect(toggle).toBeFocused();
  await page.keyboard.press("Enter");

  const menu = page.locator("dialog.k-dropdown-content[open]");
  await expect(menu).toBeVisible();
  if (disabledAction) {
    await expect(menu.getByRole("button", { name: disabledAction, exact: true })).toBeDisabled();
  }
  const button = menu.getByRole("button", { name: action, exact: true });
  await button.focus();
  await page.keyboard.press("Enter");
}

test("starts empty and saves a table built one column at a time", async ({ page }) => {
  await page.goto("/panel/pages/empty");

  const field = page.locator(".k-table-field");
  const columns = field.locator("thead .k-table-header");
  const addColumn = field.getByRole("button", { name: "Column", exact: true });
  const addRow = field.getByRole("button", { name: "Row", exact: true });
  await expect(field.locator(".k-empty")).toContainText("No columns yet");
  await expect(field.locator(".k-empty")).toHaveAttribute("data-theme", "empty");
  await expect(field.locator(".k-table .k-empty")).toHaveCount(0);
  await expect(addRow).toBeDisabled();

  await addColumn.click();
  await expect(columns).toHaveCount(1);
  await expect(addRow).toBeEnabled();
  await columns.first().locator("input").fill("Name");
  await addRow.click();
  await field.locator("tbody .k-table-cell [contenteditable=true]").fill("First");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
  await page.reload();

  await expect(columns).toHaveCount(1);
  await expect(columns.first().locator("input")).toHaveValue("Name");
  await expect(field.locator("tbody .k-table-cell [contenteditable=true]")).toHaveText("First");

  await field.locator(".k-button-group").getByRole("button", { name: "Options", exact: true }).click();
  await page.locator("dialog.k-dropdown-content[open]").getByRole("button", { name: "Delete all", exact: true }).click();
  const dialog = page.locator("form.k-dialog").filter({ hasText: "Do you really want to delete all entries?" });
  await dialog.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(field.locator(".k-empty")).toContainText("No columns yet");
  await expect(addRow).toBeDisabled();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
  await page.reload();
  await expect(field.locator(".k-empty")).toContainText("No columns yet");
});

test("retains headerless columns only after a row is added", async ({ page }) => {
  await page.goto("/panel/pages/empty-headerless");

  const field = page.locator(".k-table-field");
  const columns = field.locator("thead .k-table-header");
  const addColumn = field.getByRole("button", { name: "Column", exact: true });
  const addRow = field.getByRole("button", { name: "Row", exact: true });
  await expect(field.locator(".k-empty")).toContainText("No columns yet");
  await expect(addRow).toBeDisabled();
  await addColumn.click();
  await expect(columns).toHaveCount(1);
  await page.reload();
  await expect(field.locator(".k-empty")).toContainText("No columns yet");

  await addColumn.click();
  await addRow.click();
  await field.locator("tbody .k-table-cell [contenteditable=true]").fill("First");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
  await page.reload();
  await expect(columns).toHaveCount(1);
  await expect(field.locator("tbody .k-table-cell [contenteditable=true]")).toHaveText("First");
});

test("allows removing the final column without a configured minimum", async ({ page }) => {
  await page.goto("/panel/pages/empty");

  const field = page.locator(".k-table-field");
  await field.getByRole("button", { name: "Column", exact: true }).click();
  await field.locator("thead input").fill("Name");
  await field.getByRole("button", { name: "Row", exact: true }).click();
  await field.locator("tbody .k-table-cell [contenteditable=true]").fill("First");

  await field.locator("thead .k-table-header").getByRole("button", { name: "Options", exact: true }).click();
  await page.locator("dialog.k-dropdown-content[open]").getByRole("button", { name: "Delete", exact: true }).click();
  const dialog = page.locator("form.k-dialog").filter({ hasText: "Do you really want to delete this column?" });
  await dialog.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(field.locator(".k-empty")).toContainText("No columns yet");
  await expect(field.getByRole("button", { name: "Row", exact: true })).toBeDisabled();

  await field.getByRole("button", { name: "Column", exact: true }).click();
  await expect(field.locator("thead .k-table-header")).toHaveCount(1);
  await expect(field.locator("tbody .k-table-cell")).toHaveCount(0);
});

test("pads a newly saved table to its configured minimum on reload", async ({ page }) => {
  await page.goto("/panel/pages/empty-minimum");

  const field = page.locator(".k-table-field");
  const columns = field.locator("thead .k-table-header");
  await expect(field.locator(".k-empty")).toContainText("No columns yet");
  await field.getByRole("button", { name: "Column", exact: true }).click();
  await expect(columns).toHaveCount(1);
  await columns.first().locator("input").fill("Name");
  await field.getByRole("button", { name: "Column", exact: true }).click();
  await expect(columns).toHaveCount(2);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
  await page.reload();
  await expect(columns).toHaveCount(3);
  await expect(columns.first().locator("input")).toHaveValue("Name");
});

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

test("centers the row button with the configured footer spacing", async ({ page }) => {
  await page.goto("/panel/pages/example");

  const field = page.locator(".k-table-field");
  const footer = field.locator("footer");
  await field.evaluate(element => element.style.setProperty("--spacing-3", "17px"));

  await expect(footer).toHaveCSS("display", "flex");
  await expect(footer).toHaveCSS("justify-content", "center");
  await expect(footer).toHaveCSS("margin-top", "17px");
});

test("reorders columns and rows using their keyboard menus", async ({ page }) => {
  await page.goto("/panel/pages/example");

  const field = page.locator(".k-table-field");
  const headers = field.locator("thead .k-table-header");
  const inputs = headers.locator("input");
  const rows = field.locator("tbody tr");
  const cells = index => rows.nth(index).locator(".k-table-cell [contenteditable=true]");
  const columnToggle = index => headers.nth(index).getByRole("button", { name: "Options", exact: true });
  const rowToggle = index => rows.nth(index).getByRole("button", { name: "Options", exact: true });
  const status = field.getByRole("status");

  await moveWithKeyboard(page, columnToggle(0), "Move right", "Move left");
  await expect(inputs.nth(0)).toHaveValue("Description");
  await expect(cells(0)).toHaveText(["Details", "First"]);
  await expect(status).toHaveText("Column moved to position 2 of 2.");
  await expect(columnToggle(1)).toBeFocused();
  await moveWithKeyboard(page, columnToggle(1), "Move left", "Move right");
  await expect(inputs.nth(0)).toHaveValue("Name");
  await expect(columnToggle(0)).toBeFocused();
  await moveWithKeyboard(page, columnToggle(0), "Move right");

  await moveWithKeyboard(page, rowToggle(0), "Move down", "Move up");
  await expect(cells(0)).toHaveText(["More details", "Second"]);
  await expect(status).toHaveText("Row moved to position 2 of 2.");
  await expect(rowToggle(1)).toBeFocused();
  await moveWithKeyboard(page, rowToggle(1), "Move up", "Move down");
  await expect(cells(0)).toHaveText(["Details", "First"]);
  await expect(rowToggle(0)).toBeFocused();
  await moveWithKeyboard(page, rowToggle(0), "Move down");

  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
  await page.reload();

  await expect(inputs.nth(0)).toHaveValue("Description");
  await expect(inputs.nth(1)).toHaveValue("Name");
  await expect(cells(0)).toHaveText(["More details", "Second"]);
  await expect(cells(1)).toHaveText(["Details", "First"]);
});

test("reorders data rows and columns without headers", async ({ page }) => {
  await page.goto("/panel/pages/headerless");

  const field = page.locator(".k-table-field");
  const headers = field.locator("thead .k-table-header");
  const rows = field.locator("tbody tr");
  const cells = index => rows.nth(index).locator(".k-table-cell [contenteditable=true]");

  await expect(rows).toHaveCount(3);
  await moveWithKeyboard(page, rows.nth(0).getByRole("button", { name: "Options", exact: true }), "Move down", "Move up");
  await expect(cells(0)).toHaveText(["First", "Details"]);
  await expect(cells(1)).toHaveText(["Name", "Description"]);
  await moveWithKeyboard(page, headers.nth(0).getByRole("button", { name: "Options", exact: true }), "Move right", "Move left");
  await expect(cells(0)).toHaveText(["Details", "First"]);
  await expect(cells(1)).toHaveText(["Description", "Name"]);
  await expect(cells(2)).toHaveText(["More details", "Second"]);

  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
  await page.reload();
  await expect(cells(0)).toHaveText(["Details", "First"]);
  await expect(cells(1)).toHaveText(["Description", "Name"]);
  await expect(cells(2)).toHaveText(["More details", "Second"]);
});

test("reorders with menus when the index is hidden", async ({ page }) => {
  await page.goto("/panel/pages/noindex");

  const field = page.locator(".k-table-field");
  const headers = field.locator("thead .k-table-header");
  const inputs = headers.locator("input");
  const rows = field.locator("tbody tr");
  const cells = index => rows.nth(index).locator(".k-table-cell [contenteditable=true]");

  await expect(field.locator(".k-table-index-column")).toHaveCount(0);
  await expect(field.locator(".k-table-sort-handle")).toHaveCount(0);
  await moveWithKeyboard(page, headers.nth(0).getByRole("button", { name: "Options", exact: true }), "Move right", "Move left");
  await expect(inputs.nth(0)).toHaveValue("Description");
  await expect(cells(0)).toHaveText(["Details", "First"]);
  await moveWithKeyboard(page, rows.nth(0).getByRole("button", { name: "Options", exact: true }), "Move down", "Move up");
  await expect(cells(0)).toHaveText(["More details", "Second"]);

  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
  await page.reload();
  await expect(inputs.nth(0)).toHaveValue("Description");
  await expect(inputs.nth(1)).toHaveValue("Name");
  await expect(cells(0)).toHaveText(["More details", "Second"]);
  await expect(cells(1)).toHaveText(["Details", "First"]);
});

test("hides move actions when sorting is disabled", async ({ page }) => {
  for (const name of ["unsortable", "noindex-unsortable"]) {
    await page.goto(`/panel/pages/${name}`);

    const field = page.locator(".k-table-field");
    const toggles = [
      field.locator("thead .k-table-header").first().getByRole("button", { name: "Options", exact: true }),
      field.locator("tbody tr").first().getByRole("button", { name: "Options", exact: true }),
    ];

    for (const toggle of toggles) {
      await toggle.focus();
      await page.keyboard.press("Enter");
      const menu = page.locator("dialog.k-dropdown-content[open]");
      await expect(menu).toBeVisible();
      await expect(menu.getByRole("button", { name: /^Move (left|right|up|down)$/ })).toHaveCount(0);
      await page.keyboard.press("Escape");
      await expect(menu).toBeHidden();
    }
  }
});

for (const [type, focusedTarget] of [
  ["column", "header"],
  ["column", "cell"],
  ["row", "header"],
  ["row", "cell"],
]) {
  test(`clears ${focusedTarget} focus when dragging a ${type}`, async ({ page }) => {
    await page.goto("/panel/pages/example");

    const field = page.locator(".k-table-field");
    const headers = field.locator("thead .k-table-header");
    const rows = field.locator("tbody tr");
    const focused = focusedTarget === "header"
      ? headers.nth(1).locator("input")
      : rows.nth(1).locator(".k-table-cell [contenteditable=true]").first();
    const dragged = type === "column"
      ? headers.first()
      : rows.first();
    const handle = dragged.locator(".k-table-sort-handle");

    await waitForSortable(page, type === "column"
      ? ".k-table-field thead tr.k-draggable"
      : ".k-table-field tbody.k-draggable");
    await dragged.hover();
    await handle.hover();
    await focused.focus();
    await expect(focused).toBeFocused();
    await expect(field.locator(".k-table-focus-outline")).toBeVisible();

    const start = await handle.boundingBox();
    expect(start).not.toBeNull();
    const x = start.x + start.width / 2;
    const y = start.y + start.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await expect(focused).toBeFocused();
    const endX = type === "column"
      ? x + 15
      : x;
    const endY = type === "row"
      ? y + 15
      : y;
    await page.mouse.move(endX, endY, { steps: 5 });
    await expect(field.locator(`.k-table-${type}-ghost-outline`)).toBeVisible();
    await expect(focused).not.toBeFocused();
    await expect(field.locator(".k-table-focus-outline")).toHaveCount(0);
    await page.mouse.up();
  });
}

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
  await handle.hover();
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
  await expect(headerInputs.nth(1)).toHaveValue("Name");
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
  await handle.hover();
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
  await expect(secondRow).toHaveText(["First", "Details"]);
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

test("keeps the table when CSV replacement is canceled", async ({ page }) => {
  await page.goto("/panel/pages/example");

  const field = page.locator(".k-table-field");
  const options = field.locator(".k-button-group").getByRole("button", { name: "Options", exact: true });
  const headers = field.locator("thead .k-table-header input");
  const rows = field.locator("tbody tr");
  const cells = index => rows.nth(index).locator(".k-table-cell [contenteditable=true]");

  await options.click();
  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    page.getByText("Import CSV", { exact: true }).click(),
  ]);
  await chooser.setFiles({
    name: "replacement.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("Product,Notes\nReplacement,Content", "utf8"),
  });

  const dialog = page.locator("form.k-dialog").filter({ hasText: "Importing this CSV file will replace all existing table contents." });
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(headers.nth(0)).toHaveValue("Name");
  await expect(headers.nth(1)).toHaveValue("Description");
  await expect(rows).toHaveCount(2);
  await expect(cells(0)).toHaveText(["First", "Details"]);
  await expect(cells(1)).toHaveText(["Second", "More details"]);

  await page.reload();
  await expect(headers.nth(0)).toHaveValue("Name");
  await expect(headers.nth(1)).toHaveValue("Description");
  await expect(rows).toHaveCount(2);
  await expect(cells(0)).toHaveText(["First", "Details"]);
  await expect(cells(1)).toHaveText(["Second", "More details"]);
});

test("keeps rows and columns when deletion is canceled", async ({ page }) => {
  await page.goto("/panel/pages/example");

  const field = page.locator(".k-table-field");
  const headers = field.locator("thead .k-table-header");
  const inputs = headers.locator("input");
  const rows = field.locator("tbody tr");
  const cells = index => rows.nth(index).locator(".k-table-cell [contenteditable=true]");
  const expectTable = async () => {
    await expect(headers).toHaveCount(3);
    await expect(inputs.nth(0)).toHaveValue("Name");
    await expect(inputs.nth(1)).toHaveValue("Description");
    await expect(inputs.nth(2)).toHaveValue("Extra");
    await expect(rows).toHaveCount(2);
    await expect(cells(0)).toHaveText(["First", "Details", "Third"]);
    await expect(cells(1)).toHaveText(["Second", "More details", "Fourth"]);
  };

  await field.getByRole("button", { name: "Column", exact: true }).click();
  await inputs.nth(2).fill("Extra");
  await cells(0).nth(2).fill("Third");
  await cells(1).nth(2).fill("Fourth");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
  await expectTable();

  for (const [toggle, message] of [
    [
      rows.nth(0).getByRole("button", { name: "Options", exact: true }),
      "Do you really want to delete this row?",
    ],
    [
      headers.nth(2).getByRole("button", { name: "Options", exact: true }),
      "Do you really want to delete this column?",
    ],
  ]) {
    await toggle.click();
    const menu = page.locator("dialog.k-dropdown-content[open]");
    const deleteButton = menu.getByRole("button", { name: "Delete", exact: true });
    await expect(deleteButton).toBeEnabled();
    await deleteButton.click();

    const dialog = page.locator("form.k-dialog").filter({ hasText: message });
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expectTable();
  }

  await page.reload();
  await expectTable();
});

test("deletes a row and keeps the remaining data after reload", async ({ page }) => {
  await page.goto("/panel/pages/example");

  const field = page.locator(".k-table-field");
  const headers = field.locator("thead .k-table-header input");
  const rows = field.locator("tbody tr");
  const cells = rows.nth(0).locator(".k-table-cell [contenteditable=true]");

  await rows.nth(0).getByRole("button", { name: "Options", exact: true }).click();
  await page.locator("dialog.k-dropdown-content[open]").getByRole("button", { name: "Delete", exact: true }).click();
  const dialog = page.locator("form.k-dialog").filter({ hasText: "Do you really want to delete this row?" });
  await dialog.getByRole("button", { name: "Delete", exact: true }).click();

  await expect(rows).toHaveCount(1);
  await expect(headers.nth(0)).toHaveValue("Name");
  await expect(headers.nth(1)).toHaveValue("Description");
  await expect(cells).toHaveText(["Second", "More details"]);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
  await page.reload();

  await expect(rows).toHaveCount(1);
  await expect(headers.nth(0)).toHaveValue("Name");
  await expect(headers.nth(1)).toHaveValue("Description");
  await expect(cells).toHaveText(["Second", "More details"]);
});

test("deletes a column and keeps the remaining data after reload", async ({ page }) => {
  await page.goto("/panel/pages/example");

  const field = page.locator(".k-table-field");
  const headers = field.locator("thead .k-table-header");
  const inputs = headers.locator("input");
  const rows = field.locator("tbody tr");
  const cells = index => rows.nth(index).locator(".k-table-cell [contenteditable=true]");

  await field.getByRole("button", { name: "Column", exact: true }).click();
  await inputs.nth(2).fill("Extra");
  await cells(0).nth(2).fill("Third");
  await cells(1).nth(2).fill("Fourth");
  await headers.nth(1).getByRole("button", { name: "Options", exact: true }).click();
  await page.locator("dialog.k-dropdown-content[open]").getByRole("button", { name: "Delete", exact: true }).click();
  const dialog = page.locator("form.k-dialog").filter({ hasText: "Do you really want to delete this column?" });
  await dialog.getByRole("button", { name: "Delete", exact: true }).click();

  await expect(headers).toHaveCount(2);
  await expect(inputs.nth(0)).toHaveValue("Name");
  await expect(inputs.nth(1)).toHaveValue("Extra");
  await expect(rows).toHaveCount(2);
  await expect(cells(0)).toHaveText(["First", "Third"]);
  await expect(cells(1)).toHaveText(["Second", "Fourth"]);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
  await page.reload();

  await expect(headers).toHaveCount(2);
  await expect(inputs.nth(0)).toHaveValue("Name");
  await expect(inputs.nth(1)).toHaveValue("Extra");
  await expect(rows).toHaveCount(2);
  await expect(cells(0)).toHaveText(["First", "Third"]);
  await expect(cells(1)).toHaveText(["Second", "Fourth"]);
});

test("duplicates a row independently and saves it across a Panel reload", async ({ page }) => {
  await page.goto("/panel/pages/example");

  const field = page.locator(".k-table-field");
  const headers = field.locator("thead .k-table-header input");
  const rows = field.locator("tbody tr");
  const cells = index => rows.nth(index).locator(".k-table-cell [contenteditable=true]");
  const expectTable = async () => {
    await expect(headers).toHaveCount(2);
    await expect(headers.nth(0)).toHaveValue("Name");
    await expect(headers.nth(1)).toHaveValue("Description");
    await expect(rows).toHaveCount(3);
    await expect(cells(0)).toHaveText(["First", "Details"]);
    await expect(cells(1)).toHaveText(["First", "Copied details"]);
    await expect(cells(2)).toHaveText(["Second", "More details"]);
  };

  await rows.nth(0).getByRole("button", { name: "Options", exact: true }).click();
  await page.locator("dialog.k-dropdown-content[open]").getByRole("button", { name: "Duplicate", exact: true }).click();
  await expect(rows).toHaveCount(3);
  await expect(cells(0)).toHaveText(["First", "Details"]);
  await expect(cells(1)).toHaveText(["First", "Details"]);
  await expect(cells(2)).toHaveText(["Second", "More details"]);
  await cells(1).nth(1).fill("Copied details");
  await expectTable();

  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
  await page.reload();
  await expectTable();
});

test("duplicates a column independently and saves it across a Panel reload", async ({ page }) => {
  await page.goto("/panel/pages/example");

  const field = page.locator(".k-table-field");
  const headers = field.locator("thead .k-table-header");
  const inputs = headers.locator("input");
  const rows = field.locator("tbody tr");
  const cells = index => rows.nth(index).locator(".k-table-cell [contenteditable=true]");
  const expectTable = async () => {
    await expect(headers).toHaveCount(3);
    await expect(inputs.nth(0)).toHaveValue("Name");
    await expect(inputs.nth(1)).toHaveValue("Copied name");
    await expect(inputs.nth(2)).toHaveValue("Description");
    await expect(rows).toHaveCount(2);
    await expect(cells(0)).toHaveText(["First", "Copied first", "Details"]);
    await expect(cells(1)).toHaveText(["Second", "Second", "More details"]);
  };

  await headers.nth(0).getByRole("button", { name: "Options", exact: true }).click();
  await page.locator("dialog.k-dropdown-content[open]").getByRole("button", { name: "Duplicate", exact: true }).click();
  await expect(headers).toHaveCount(3);
  await expect(inputs.nth(0)).toHaveValue("Name");
  await expect(inputs.nth(1)).toHaveValue("Name");
  await expect(inputs.nth(2)).toHaveValue("Description");
  await expect(rows).toHaveCount(2);
  await expect(cells(0)).toHaveText(["First", "First", "Details"]);
  await expect(cells(1)).toHaveText(["Second", "Second", "More details"]);
  await inputs.nth(1).fill("Copied name");
  await cells(0).nth(1).fill("Copied first");
  await expectTable();

  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
  await page.reload();
  await expectTable();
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
