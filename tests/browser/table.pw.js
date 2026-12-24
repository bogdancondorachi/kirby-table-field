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

async function moveToRowPlaceholder(page, field, target, outsideX) {
  const placeholder = field.locator(".k-table-row-ghost-outline");
  await expect(placeholder).toBeVisible();

  const targetBounds = await target.boundingBox();
  const placeholderBounds = await placeholder.boundingBox();
  expect(targetBounds).not.toBeNull();
  expect(placeholderBounds).not.toBeNull();
  expect(placeholderBounds.y).toBeGreaterThanOrEqual(targetBounds.y + targetBounds.height - 1);

  const x = placeholderBounds.x + placeholderBounds.width / 2;
  const y = placeholderBounds.y + placeholderBounds.height / 2;
  if (outsideX !== undefined) {
    await page.mouse.move(outsideX, y, { steps: 10 });
  }
  await page.mouse.move(x, y, { steps: 20 });

  const finalTargetBounds = await target.boundingBox();
  const finalPlaceholderBounds = await placeholder.boundingBox();
  expect(finalTargetBounds).not.toBeNull();
  expect(finalPlaceholderBounds).not.toBeNull();
  expect(finalPlaceholderBounds.y).toBeGreaterThanOrEqual(finalTargetBounds.y + finalTargetBounds.height - 1);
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
  await expect(addRow).toHaveCount(0);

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
  await expect(addRow).toHaveCount(0);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
  await page.reload();
  await expect(field.locator(".k-empty")).toContainText("No columns yet");
});

for (const [fixture, prependColumns, prependRows] of [
  ["example", false, false],
  ["prepend-false", false, false],
  ["prepend-both", true, true],
  ["prepend-columns", true, false],
  ["prepend-rows", false, true],
]) {
  test(`adds columns and rows in the configured position: ${fixture}`, async ({ page }) => {
    await page.goto(`/panel/pages/${fixture}`);

    const field = page.locator(".k-table-field");
    const inputs = field.locator("thead .k-table-header input");
    const rows = field.locator("tbody tr:has(.k-table-cell)");
    const cells = index => rows.nth(index).locator("[contenteditable=true]");
    await field.getByRole("button", { name: "Column", exact: true }).click();
    await inputs.nth(prependColumns ? 0 : 2).fill("New column");
    await field.getByRole("button", { name: "Row", exact: true }).click();
    await cells(prependRows ? 0 : 2).first().fill("New row");

    const assertTable = async () => {
      await expect(inputs).toHaveCount(3);
      for (const [index, value] of (prependColumns
        ? ["New column", "Name", "Description"]
        : ["Name", "Description", "New column"]).entries()) {
        await expect(inputs.nth(index)).toHaveValue(value);
      }
      await expect(rows).toHaveCount(3);
      await expect(cells(prependRows ? 0 : 2)).toHaveText(["New row", "", ""]);
      await expect(cells(prependRows ? 1 : 0)).toHaveText(prependColumns
        ? ["", "First", "Details"]
        : ["First", "Details", ""]);
      await expect(cells(prependRows ? 2 : 1)).toHaveText(prependColumns
        ? ["", "Second", "More details"]
        : ["Second", "More details", ""]);
    };

    await assertTable();
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
    await page.reload();
    await assertTable();
  });
}

test("prepends rows and columns without headers", async ({ page }) => {
  await page.goto("/panel/pages/prepend-headerless");

  const field = page.locator(".k-table-field");
  const rows = field.locator("tbody tr:has(.k-table-cell)");
  const cells = index => rows.nth(index).locator("[contenteditable=true]");
  await field.getByRole("button", { name: "Column", exact: true }).click();
  await field.getByRole("button", { name: "Row", exact: true }).click();
  await cells(0).first().fill("New row");
  await expect(rows).toHaveCount(4);
  await expect(cells(0)).toHaveText(["New row", "", ""]);
  await expect(cells(1)).toHaveText(["", "Name", "Description"]);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
  await page.reload();
  await expect(cells(0)).toHaveText(["New row", "", ""]);
  await expect(cells(1)).toHaveText(["", "Name", "Description"]);
});

test("prepends when building a headerless table from empty", async ({ page }) => {
  await page.goto("/panel/pages/empty-prepend-headerless");

  const field = page.locator(".k-table-field");
  const rows = field.locator("tbody tr:has(.k-table-cell)");
  const cells = index => rows.nth(index).locator("[contenteditable=true]");
  await field.getByRole("button", { name: "Column", exact: true }).click();
  await field.getByRole("button", { name: "Row", exact: true }).click();
  await cells(0).first().fill("Existing");
  await field.getByRole("button", { name: "Column", exact: true }).click();
  await field.getByRole("button", { name: "Row", exact: true }).click();
  await cells(0).first().fill("New");
  await expect(cells(0)).toHaveText(["New", ""]);
  await expect(cells(1)).toHaveText(["", "Existing"]);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
  await page.reload();
  await expect(cells(0)).toHaveText(["New", ""]);
  await expect(cells(1)).toHaveText(["", "Existing"]);
});

test("preserves explicit insert positions when prepend is enabled", async ({ page }) => {
  await page.goto("/panel/pages/prepend-both");

  const field = page.locator(".k-table-field");
  const headers = field.locator("thead .k-table-header");
  const rows = field.locator("tbody tr:has(.k-table-cell)");
  const cells = index => rows.nth(index).locator("[contenteditable=true]");
  const menu = page.locator("dialog.k-dropdown-content[open]");
  await headers.first().getByRole("button", { name: "Options", exact: true }).click();
  await menu.getByRole("button", { name: "Insert after", exact: true }).click();
  await expect(headers.nth(0).locator("input")).toHaveValue("Name");
  await expect(headers.nth(1).locator("input")).toHaveValue("");
  await expect(headers.nth(2).locator("input")).toHaveValue("Description");
  await rows.first().getByRole("button", { name: "Options", exact: true }).click();
  await menu.getByRole("button", { name: "Insert after", exact: true }).click();
  await expect(cells(0)).toHaveText(["First", "", "Details"]);
  await expect(cells(1)).toHaveText(["", "", ""]);
  await expect(cells(2)).toHaveText(["Second", "", "More details"]);
});

test("paginates data rows while retaining edits and global row actions", async ({ page }) => {
  await page.goto("/panel/pages/paginated");

  const field = page.locator(".k-table-field");
  const rows = field.locator("tbody tr:has(.k-table-cell)");
  const cells = index => rows.nth(index).locator("[contenteditable=true]");
  const pagination = field.locator(".k-table-pagination");
  await expect(pagination).toContainText("1-2 / 5");
  await expect(rows).toHaveCount(2);
  await expect(cells(0)).toHaveText(["One", "1"]);
  await pagination.getByRole("button", { name: "Next", exact: true }).click();
  await expect(pagination).toContainText("3-4 / 5");
  await expect(rows.first().locator(".k-table-index")).toHaveText("3");
  await expect(cells(0)).toHaveText(["Three", "3"]);
  await cells(0).first().fill("Updated");
  await moveWithKeyboard(page, rows.first().getByRole("button", { name: "Options", exact: true }), "Move up");
  await expect(pagination).toContainText("1-2 / 5");
  await expect(cells(1)).toHaveText(["Updated", "3"]);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
  await page.reload();
  await expect(cells(1)).toHaveText(["Updated", "3"]);
  await pagination.getByRole("button", { name: "Next", exact: true }).click();
  await expect(cells(0)).toHaveText(["Two", "2"]);
});

for (const [fixture, expectedPage] of [
  ["paginated-single", "3 / 3"],
  ["paginated-prepend", "1 / 3"],
]) {
  test(`shows a newly added row on its page: ${fixture}`, async ({ page }) => {
    await page.goto(`/panel/pages/${fixture}`);

    const field = page.locator(".k-table-field");
    const pagination = field.locator(".k-table-pagination");
    await field.getByRole("button", { name: "Row", exact: true }).click();
    await expect(pagination).toContainText(expectedPage);
    const row = field.locator("tbody tr:has(.k-table-cell)");
    await expect(row).toHaveCount(1);
    await row.locator("[contenteditable=true]").first().fill("New");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
    await page.reload();
    if (fixture === "paginated-single") {
      await pagination.getByRole("button", { name: "Next", exact: true }).click();
      await pagination.getByRole("button", { name: "Next", exact: true }).click();
    }
    await expect(row.locator("[contenteditable=true]").first()).toHaveText("New");
  });
}

test("paginates headerless tables and keeps sorting disabled when configured", async ({ page }) => {
  await page.goto("/panel/pages/paginated-headerless");
  const field = page.locator(".k-table-field");
  const row = field.locator("tbody tr:has(.k-table-cell)");
  const pagination = field.locator(".k-table-pagination");
  await expect(row.locator("[contenteditable=true]")).toHaveText(["Name", "Description"]);
  await pagination.getByRole("button", { name: "Next", exact: true }).click();
  await expect(row.locator("[contenteditable=true]")).toHaveText(["First", "Details"]);

  await page.goto("/panel/pages/paginated-unsortable");
  await expect(field.locator(".k-table-sort-handle")).toHaveCount(0);
  await expect(field.locator("tbody.k-draggable")).toHaveCount(0);
});

test("returns to the previous page when the last row on a page is deleted", async ({ page }) => {
  await page.goto("/panel/pages/paginated");

  const field = page.locator(".k-table-field");
  const pagination = field.locator(".k-table-pagination");
  const rows = field.locator("tbody tr:has(.k-table-cell)");
  await pagination.getByRole("button", { name: "Next", exact: true }).click();
  await pagination.getByRole("button", { name: "Next", exact: true }).click();
  await expect(pagination).toContainText("5-5 / 5");
  await rows.first().getByRole("button", { name: "Options", exact: true }).click();
  await page.locator("dialog.k-dropdown-content[open]").getByRole("button", { name: "Delete", exact: true }).click();
  await page.locator("form.k-dialog").filter({ hasText: "Do you really want to delete this row?" }).getByRole("button", { name: "Delete", exact: true }).click();
  await expect(pagination).toContainText("3-4 / 4");
  await expect(rows.first().locator("[contenteditable=true]")).toHaveText(["Three", "3"]);
});

test("drags a row to a position on another page", async ({ page }) => {
  await page.goto("/panel/pages/paginated");

  const field = page.locator(".k-table-field");
  const pagination = field.locator(".k-table-pagination");
  const rows = field.locator("tbody tr:has(.k-table-cell):visible");
  await expect(pagination).not.toHaveClass(/k-table-pagination-(prev|next)-zone/);
  await waitForSortable(page, ".k-table-field tbody.k-draggable");
  await rows.first().hover();
  const handle = rows.first().locator(".k-table-sort-handle");
  await handle.hover();
  const start = await handle.boundingBox();
  const barBeforeDrag = await pagination.boundingBox();
  const next = await pagination.getByRole("button", { name: "Next", exact: true }).boundingBox();
  expect(start).not.toBeNull();
  expect(barBeforeDrag).not.toBeNull();
  expect(next).not.toBeNull();
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2 + 15, { steps: 5 });
  await expect(field.locator(".k-table-row-ghost-outline")).toBeVisible();
  await expect(pagination).toHaveClass(/k-table-pagination-next-zone/);
  await expect(pagination).not.toHaveClass(/k-table-pagination-prev-zone/);
  const bar = await pagination.boundingBox();
  expect(bar).not.toBeNull();
  expect(Math.abs(bar.y - barBeforeDrag.y)).toBeLessThan(0.5);
  expect(bar.x + bar.width * 0.9).toBeGreaterThan(next.x + next.width);
  await page.mouse.move(bar.x + bar.width * 0.1, bar.y + bar.height / 2, { steps: 10 });
  await page.waitForTimeout(700);
  await expect(pagination).toContainText("1-2 / 5");
  await expect(pagination).not.toHaveClass(/k-table-pagination-prev-active/);
  await page.mouse.move(bar.x + bar.width * 0.9, bar.y + bar.height / 2, { steps: 10 });
  await expect(pagination).toHaveClass(/k-table-pagination-next-active/);
  const indicator = await pagination.evaluate((element) => {
    const reference = document.createElement("span");
    reference.style.cssText = "position:absolute;visibility:hidden;background:hsla(var(--color-blue-hs),var(--color-blue-l-300),0.65)";
    element.append(reference);
    const style = getComputedStyle(element, "::after");
    const result = {
      color: style.backgroundColor,
      dropzoneColor: getComputedStyle(reference).backgroundColor,
      blendMode: style.mixBlendMode,
      outline: style.outlineStyle,
      radius: style.borderRadius,
      indicatorLayer: Number(style.zIndex),
      detailsLayer: Number(getComputedStyle(element.querySelector(".k-pagination-details")).zIndex),
    };
    reference.remove();
    return result;
  });
  expect(indicator.color).toBe(indicator.dropzoneColor);
  expect(indicator.blendMode).toBe("normal");
  expect(indicator.outline).toBe("none");
  expect(Number.parseFloat(indicator.radius)).toBeGreaterThan(0);
  expect(indicator.detailsLayer).toBeGreaterThan(indicator.indicatorLayer);
  await expect(pagination).toContainText("3-4 / 5");
  await moveToRowPlaceholder(page, field, rows.filter({ hasText: "Four" }));
  await page.mouse.up();
  await expect(pagination).not.toHaveClass(/k-table-pagination-(prev|next)-(zone|active)/);
  await expect(pagination).toContainText("3-4 / 5");
  await expect(rows.nth(0).locator("[contenteditable=true]")).toHaveText(["Four", "4"]);
  await expect(rows.nth(1).locator("[contenteditable=true]")).toHaveText(["One", "1"]);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
  await page.reload();
  await expect(rows.nth(0).locator("[contenteditable=true]")).toHaveText(["Two", "2"]);
  await expect(rows.nth(1).locator("[contenteditable=true]")).toHaveText(["Three", "3"]);
  await pagination.getByRole("button", { name: "Next", exact: true }).click();
  await expect(rows.nth(0).locator("[contenteditable=true]")).toHaveText(["Four", "4"]);
  await expect(rows.nth(1).locator("[contenteditable=true]")).toHaveText(["One", "1"]);
});

test("drags a row to the previous page with a one-row limit", async ({ page }) => {
  await page.goto("/panel/pages/paginated-single");

  const field = page.locator(".k-table-field");
  const pagination = field.locator(".k-table-pagination");
  const rows = field.locator("tbody tr:has(.k-table-cell):visible");
  await pagination.getByRole("button", { name: "Next", exact: true }).click();
  await expect(rows.first().locator("[contenteditable=true]")).toHaveText(["Second", "More details"]);
  await waitForSortable(page, ".k-table-field tbody.k-draggable");
  await rows.first().hover();
  const handle = rows.first().locator(".k-table-sort-handle");
  await handle.hover();
  const start = await handle.boundingBox();
  const previous = await pagination.getByRole("button", { name: "Previous", exact: true }).boundingBox();
  expect(start).not.toBeNull();
  expect(previous).not.toBeNull();
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2 + 15, { steps: 5 });
  const bar = await pagination.boundingBox();
  expect(bar).not.toBeNull();
  expect(bar.x + bar.width * 0.1).toBeLessThan(previous.x);
  await page.mouse.move(bar.x + bar.width * 0.1, bar.y + bar.height / 2, { steps: 10 });
  await expect(pagination).toHaveClass(/k-table-pagination-prev-active/);
  expect(Number.parseFloat(await pagination.evaluate(element => getComputedStyle(element, "::before").borderRadius))).toBeGreaterThan(0);
  await expect(pagination).toContainText("1 / 2");
  const target = await rows.filter({ hasText: "First" }).boundingBox();
  expect(target).not.toBeNull();
  await page.mouse.move(target.x + target.width / 2, target.y + target.height * 0.2, { steps: 20 });
  await page.mouse.up();
  await expect(rows.first().locator("[contenteditable=true]")).toHaveText(["Second", "More details"]);
  await pagination.getByRole("button", { name: "Next", exact: true }).click();
  await expect(rows.first().locator("[contenteditable=true]")).toHaveText(["First", "Details"]);
});

for (const [direction, source, target, expected] of [
  [
    "next",
    "One",
    "Four",
    ["Four", "One"],
  ],
  [
    "previous",
    "Three",
    "One",
    ["Three", "One"],
  ],
]) {
  test(`drags a row to the ${direction} page from outside the table`, async ({ page }) => {
    await page.goto("/panel/pages/paginated");

    const field = page.locator(".k-table-field");
    const table = field.locator(".k-table");
    const pagination = field.locator(".k-table-pagination");
    const rows = field.locator("tbody tr:has(.k-table-cell):visible");
    if (direction === "previous") {
      await pagination.getByRole("button", { name: "Next", exact: true }).click();
    }

    await waitForSortable(page, ".k-table-field tbody.k-draggable");
    const sourceRow = rows.filter({ hasText: source });
    await sourceRow.hover();
    const handle = sourceRow.locator(".k-table-sort-handle");
    await handle.hover();
    const start = await handle.boundingBox();
    const bounds = await table.boundingBox();
    expect(start).not.toBeNull();
    expect(bounds).not.toBeNull();
    const x = direction === "next"
      ? bounds.x + bounds.width + 10
      : bounds.x - 10;
    expect(x).toBeGreaterThan(0);
    expect(x).toBeLessThan(page.viewportSize().width);

    await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
    await page.mouse.down();
    await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2 + 15, { steps: 5 });
    await expect(field.locator(".k-table-row-ghost-outline")).toBeVisible();
    await page.mouse.move(x, bounds.y - 5, { steps: 10 });
    await page.waitForTimeout(700);
    await expect(pagination).toContainText(direction === "next"
      ? "1-2 / 5"
      : "3-4 / 5");
    await page.mouse.move(x, start.y + start.height / 2, { steps: 10 });
    await expect(pagination).toContainText(direction === "next"
      ? "3-4 / 5"
      : "1-2 / 5");

    if (direction === "next") {
      await moveToRowPlaceholder(page, field, rows.filter({ hasText: target }), x);
    } else {
      const destination = await rows.filter({ hasText: target }).boundingBox();
      expect(destination).not.toBeNull();
      await page.mouse.move(destination.x + destination.width / 2, destination.y + destination.height * 0.2, { steps: 20 });
    }
    await page.waitForTimeout(700);
    await expect(pagination).toContainText(direction === "next"
      ? "3-4 / 5"
      : "1-2 / 5");
    await page.mouse.up();
    await expect(rows.nth(0).locator("[contenteditable=true]").first()).toHaveText(expected[0]);
    await expect(rows.nth(1).locator("[contenteditable=true]").first()).toHaveText(expected[1]);
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
    await page.reload();
    if (direction === "next") {
      await pagination.getByRole("button", { name: "Next", exact: true }).click();
    }
    await expect(rows.nth(0).locator("[contenteditable=true]").first()).toHaveText(expected[0]);
    await expect(rows.nth(1).locator("[contenteditable=true]").first()).toHaveText(expected[1]);
  });
}

test("continues changing pages while dragging alongside the table", async ({ page }) => {
  await page.goto("/panel/pages/paginated");

  const field = page.locator(".k-table-field");
  const pagination = field.locator(".k-table-pagination");
  const rows = field.locator("tbody tr:has(.k-table-cell):visible");
  await waitForSortable(page, ".k-table-field tbody.k-draggable");
  await rows.first().hover();
  const handle = rows.first().locator(".k-table-sort-handle");
  await handle.hover();
  const start = await handle.boundingBox();
  const bounds = await field.locator(".k-table").boundingBox();
  expect(start).not.toBeNull();
  expect(bounds).not.toBeNull();
  const x = bounds.x + bounds.width + 10;
  expect(x).toBeLessThan(page.viewportSize().width);

  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2 + 15, { steps: 5 });
  await page.mouse.move(x, start.y + start.height / 2, { steps: 10 });
  await expect(pagination).toContainText("5-5 / 5");
  await expect(pagination).not.toHaveClass(/k-table-pagination-next-active/);
  await moveToRowPlaceholder(page, field, rows.filter({ hasText: "Five" }), x);
  await page.mouse.up();
  await expect(rows.first().locator("[contenteditable=true]").first()).toHaveText("One");
});

test("initializes and saves the configured minimum columns and rows", async ({ page }) => {
  await page.goto("/panel/pages/empty-both-minimums");

  const field = page.locator(".k-table-field");
  await field.getByRole("button", { name: "No columns yet", exact: true }).focus();
  await page.keyboard.press("Enter");
  const columns = field.locator("thead .k-table-header");
  const rows = field.locator("tbody tr:has(.k-table-cell)");
  await expect(columns).toHaveCount(2);
  await expect(rows).toHaveCount(3);
  await expect(rows.first().locator(".k-table-cell")).toHaveCount(2);
  await columns.first().locator("input").fill("Name");
  await rows.first().locator("[contenteditable=true]").first().fill("First");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
  await page.reload();
  await expect(columns).toHaveCount(2);
  await expect(rows).toHaveCount(3);
  await expect(rows.first().locator("[contenteditable=true]").first()).toHaveText("First");
});

for (const fixture of ["both-minimums", "headerless-both-minimums"]) {
  test(`delete all resets an optional table with minimums: ${fixture}`, async ({ page }) => {
    await page.goto(`/panel/pages/${fixture}`);

    const field = page.locator(".k-table-field");
    const options = field.locator(".k-button-group").getByRole("button", { name: "Options", exact: true });
    const menu = page.locator("dialog.k-dropdown-content[open]");
    await options.click();
    await menu.getByRole("button", { name: "Delete all", exact: true }).click();
    await page.locator("form.k-dialog").filter({ hasText: "Do you really want to delete all entries?" }).getByRole("button", { name: "Delete", exact: true }).click();
    await expect(field.locator(".k-empty")).toContainText("No columns yet");
    await options.click();
    await expect(menu.getByRole("button", { name: "Delete all", exact: true })).toBeDisabled();
    await page.keyboard.press("Escape");

    const save = page.getByRole("button", { name: "Save", exact: true });
    await save.click();
    await expect(save).toBeDisabled();
    await page.reload();
    await expect(field.locator(".k-empty")).toContainText("No columns yet");
  });
}

for (const fixture of [
  "required-no-limits",
  "required-max-columns",
  "required-zero-max-rows",
  "required-both-minimums",
  "required-min-columns",
  "required-min-rows",
  "required-zero-min-columns",
]) {
  test(`delete all can clear a required table: ${fixture}`, async ({ page }) => {
    await page.goto(`/panel/pages/${fixture}`);

    const field = page.locator(".k-table-field");
    await field.locator(".k-button-group").getByRole("button", { name: "Options", exact: true }).click();
    await page.locator("dialog.k-dropdown-content[open]").getByRole("button", { name: "Delete all", exact: true }).click();
    await page.locator("form.k-dialog").filter({ hasText: "Do you really want to delete all entries?" }).getByRole("button", { name: "Delete", exact: true }).click();
    await expect(field.locator(".k-empty")).toContainText("No columns yet");
    await expect(field.locator(".k-label-invalid")).toBeVisible();
    await page.getByRole("button", { name: "Save", exact: true }).click();
    const error = page.getByRole("dialog").filter({ hasText: "Please, fix the following issues:" });
    await expect(error).toContainText("Please enter something");
  });
}

test("blocks saving an incomplete table until it meets both minimums", async ({ page }) => {
  await page.goto("/panel/pages/empty-both-minimums");

  const field = page.locator(".k-table-field");
  const addColumn = field.getByRole("button", { name: "Column", exact: true });
  const addRow = field.getByRole("button", { name: "Row", exact: true });
  const save = page.getByRole("button", { name: "Save", exact: true });
  const invalid = field.locator(".k-label-invalid");
  await expect(invalid).toBeHidden();
  await addColumn.click();
  await field.locator("thead input").fill("Name");
  await expect(invalid).toBeVisible();
  await expect(invalid).toHaveAttribute("title", "The field is invalid");
  await save.click();

  const error = page.getByRole("dialog").filter({ hasText: "Please, fix the following issues:" });
  await expect(error).toContainText("The minimum number of columns is 2.");
  await expect(error).toContainText("The minimum number of rows is 3.");
  await page.keyboard.press("Escape");
  await expect(error).toBeHidden();

  await addColumn.click();
  await addRow.click();
  await addRow.click();
  await addRow.click();
  await expect(invalid).toBeHidden();
  await save.click();
  await expect(save).toBeDisabled();
  await page.reload();
  await expect(field.locator("thead .k-table-header")).toHaveCount(2);
  await expect(field.locator("tbody tr:has(.k-table-cell)")).toHaveCount(3);
  await expect(field.locator("thead input").first()).toHaveValue("Name");
});

for (const [fixture, columnCount, rowCount] of [
  ["empty-minimum", 3, 0],
  ["empty-row-minimum", 1, 2],
]) {
  test(`initializes a single configured minimum: ${fixture}`, async ({ page }) => {
    await page.goto(`/panel/pages/${fixture}`);

    const field = page.locator(".k-table-field");
    await field.getByRole("button", { name: "No columns yet", exact: true }).click();
    await expect(field.locator("thead .k-table-header")).toHaveCount(columnCount);
    await expect(field.locator("tbody tr:has(.k-table-cell)")).toHaveCount(rowCount);
  });
}

test("initializes configured minimums without headers", async ({ page }) => {
  await page.goto("/panel/pages/empty-headerless-minimums");

  const field = page.locator(".k-table-field");
  await field.getByRole("button", { name: "No columns yet", exact: true }).click();
  await expect(field.locator("thead .k-table-header")).toHaveCount(2);
  const rows = field.locator("tbody tr:has(.k-table-cell)");
  await expect(rows).toHaveCount(2);
  await expect(rows.first().locator(".k-table-cell")).toHaveCount(2);
  await rows.first().locator("[contenteditable=true]").first().fill("First");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
  await page.reload();
  await expect(field.locator("thead .k-table-header")).toHaveCount(2);
  await expect(rows).toHaveCount(2);
  await expect(rows.first().locator("[contenteditable=true]").first()).toHaveText("First");
});

test("validates and deletes headerless required tables as rows are added and removed", async ({ page }) => {
  await page.goto("/panel/pages/empty-headerless-required");

  const field = page.locator(".k-table-field");
  const invalid = field.locator(".k-label-invalid");
  const columns = field.locator("thead .k-table-header");
  const rows = field.locator("tbody tr:has(.k-table-cell)");
  const menu = page.locator("dialog.k-dropdown-content[open]");
  await expect(invalid).toBeVisible();
  await field.getByRole("button", { name: "Column", exact: true }).click();
  await expect(invalid).toBeVisible();
  await field.getByRole("button", { name: "Row", exact: true }).click();
  await expect(invalid).toBeVisible();
  await field.getByRole("button", { name: "Column", exact: true }).click();
  await field.getByRole("button", { name: "Row", exact: true }).click();
  await expect(invalid).toBeHidden();

  for (let count = 2; count > 0; count--) {
    await rows.first().getByRole("button", { name: "Options", exact: true }).click();
    await menu.getByRole("button", { name: "Delete", exact: true }).click();
    await page.locator("form.k-dialog").filter({ hasText: "Do you really want to delete this row?" }).getByRole("button", { name: "Delete", exact: true }).click();
    await expect(rows).toHaveCount(count - 1);
    await expect(invalid).toBeVisible();
  }

  await expect(columns).toHaveCount(2);
  await columns.first().getByRole("button", { name: "Options", exact: true }).click();
  await menu.getByRole("button", { name: "Delete", exact: true }).click();
  await page.locator("form.k-dialog").filter({ hasText: "Do you really want to delete this column?" }).getByRole("button", { name: "Delete", exact: true }).click();
  await expect(columns).toHaveCount(1);
  await expect(invalid).toBeVisible();
});

test("does not mark an uneditable table invalid for its limits", async ({ page }) => {
  await page.goto("/panel/pages/disabled-invalid-limits");
  const field = page.locator(".k-table-field");
  await expect(field.locator("thead .k-table-header")).toHaveCount(2);
  await expect(field.locator(".k-label-invalid")).toBeHidden();
});

for (const fixture of [
  "empty",
  "empty-zero-minimum",
  "empty-disabled-minimums",
  "zero-columns-min-rows",
]) {
  test(`keeps the empty state non-interactive when initialization is unavailable: ${fixture}`, async ({ page }) => {
    await page.goto(`/panel/pages/${fixture}`);

    const empty = page.locator(".k-table-field .k-empty");
    await expect(empty).toBeVisible();
    await expect(empty).not.toHaveAttribute("type", "button");
  });
}

test("retains headerless columns only after a row is added", async ({ page }) => {
  await page.goto("/panel/pages/empty-headerless");

  const field = page.locator(".k-table-field");
  const columns = field.locator("thead .k-table-header");
  const addColumn = field.getByRole("button", { name: "Column", exact: true });
  const addRow = field.getByRole("button", { name: "Row", exact: true });
  await expect(field.locator(".k-empty")).toContainText("No columns yet");
  await expect(addRow).toHaveCount(0);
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
  await expect(field.getByRole("button", { name: "Row", exact: true })).toHaveCount(0);

  await field.getByRole("button", { name: "Column", exact: true }).click();
  await expect(field.locator("thead .k-table-header")).toHaveCount(1);
  await expect(field.locator("tbody .k-table-cell")).toHaveCount(0);
});

test("preserves a table below its column minimum on reload", async ({ page }) => {
  await page.goto("/panel/pages/below-column-minimum");

  const field = page.locator(".k-table-field");
  const columns = field.locator("thead .k-table-header");
  await page.reload();
  await expect(columns).toHaveCount(2);
  await expect(columns.first().locator("input")).toHaveValue("Name");
  await columns.first().getByRole("button", { name: "Options", exact: true }).click();
  const menu = page.locator("dialog.k-dropdown-content[open]");
  await expect(menu.getByRole("button", { name: "Delete", exact: true })).toBeEnabled();
  await page.keyboard.press("Escape");
  await field.locator(".k-button-group").getByRole("button", { name: "Options", exact: true }).click();
  await expect(menu.getByRole("button", { name: "Delete all", exact: true })).toBeEnabled();
});

test("allows more than eight columns when no maximum is configured", async ({ page }) => {
  await page.goto("/panel/pages/empty");

  const field = page.locator(".k-table-field");
  const addColumn = field.getByRole("button", { name: "Column", exact: true });
  const columns = field.locator("thead .k-table-header");
  for (let i = 0; i < 9; i++) {
    await addColumn.click();
  }
  await expect(columns).toHaveCount(9);
  await expect(addColumn).toBeEnabled();
  await columns.first().getByRole("button", { name: "Options", exact: true }).click();
  const menu = page.locator("dialog.k-dropdown-content[open]");
  await expect(menu.getByRole("button", { name: "Insert after", exact: true })).toBeEnabled();
  await expect(menu.getByRole("button", { name: "Duplicate", exact: true })).toBeEnabled();
});

test("enforces configured column maxima, including zero", async ({ page }) => {
  await page.goto("/panel/pages/column-limit");

  const field = page.locator(".k-table-field");
  await expect(field.locator("thead .k-table-header")).toHaveCount(2);
  await expect(field.getByRole("button", { name: "Column", exact: true })).toBeDisabled();
  await field.locator("thead .k-table-header").first().getByRole("button", { name: "Options", exact: true }).click();
  const menu = page.locator("dialog.k-dropdown-content[open]");
  await expect(menu.getByRole("button", { name: "Insert before", exact: true })).toBeDisabled();
  await expect(menu.getByRole("button", { name: "Duplicate", exact: true })).toBeDisabled();
  await page.keyboard.press("Escape");

  await page.goto("/panel/pages/zero-columns");
  await expect(field.locator(".k-empty")).toContainText("No columns yet");
  await expect(field.getByRole("button", { name: "Column", exact: true })).toBeDisabled();
});

test("enforces configured row limits across row and table actions", async ({ page }) => {
  await page.goto("/panel/pages/row-limits");

  const field = page.locator(".k-table-field");
  const rows = field.locator("tbody tr:has(.k-table-cell)");
  const addRow = field.getByRole("button", { name: "Row", exact: true });
  const menu = page.locator("dialog.k-dropdown-content[open]");
  await expect(rows).toHaveCount(2);
  await expect(addRow).toHaveCount(0);
  await rows.first().getByRole("button", { name: "Options", exact: true }).click();
  await expect(menu.getByRole("button", { name: "Insert before", exact: true })).toBeDisabled();
  await expect(menu.getByRole("button", { name: "Insert after", exact: true })).toBeDisabled();
  await expect(menu.getByRole("button", { name: "Duplicate", exact: true })).toBeDisabled();
  await menu.getByRole("button", { name: "Delete", exact: true }).click();
  await page.locator("form.k-dialog").filter({ hasText: "Do you really want to delete this row?" }).getByRole("button", { name: "Delete", exact: true }).click();

  await expect(rows).toHaveCount(1);
  await expect(addRow).toBeEnabled();
  await rows.first().getByRole("button", { name: "Options", exact: true }).click();
  await menu.getByRole("button", { name: "Delete", exact: true }).click();
  await page.locator("form.k-dialog").filter({ hasText: "Do you really want to delete this row?" }).getByRole("button", { name: "Delete", exact: true }).click();
  await expect(rows).toHaveCount(0);
  await expect(field.locator(".k-label-invalid")).toBeVisible();
  await field.locator(".k-button-group").getByRole("button", { name: "Options", exact: true }).click();
  await expect(menu.getByRole("button", { name: "Delete all", exact: true })).toBeEnabled();
  await page.keyboard.press("Escape");

  const headers = field.locator("thead .k-table-header");
  await headers.last().getByRole("button", { name: "Options", exact: true }).click();
  await menu.getByRole("button", { name: "Delete", exact: true }).click();
  await page.locator("form.k-dialog").filter({ hasText: "Do you really want to delete this column?" }).getByRole("button", { name: "Delete", exact: true }).click();
  await expect(headers).toHaveCount(1);
  await headers.first().getByRole("button", { name: "Options", exact: true }).click();
  await menu.getByRole("button", { name: "Delete", exact: true }).click();
  await page.locator("form.k-dialog").filter({ hasText: "Do you really want to delete this column?" }).getByRole("button", { name: "Delete", exact: true }).click();
  await expect(field.locator(".k-empty")).toContainText("No columns yet");
  await expect(field.locator(".k-label-invalid")).toBeHidden();
});

test("rejects CSV rows when no columns can be imported", async ({ page }) => {
  await page.goto("/panel/pages/zero-columns-min-rows");

  const field = page.locator(".k-table-field");
  await field.locator("input[type=file]").setInputFiles({
    name: "rows.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("Name\nFirst"),
  });
  await expect(page.getByText("Cannot import rows when the maximum number of columns is zero.")).toBeVisible();
  await expect(field.locator(".k-empty")).toContainText("No columns yet");
});

test("preserves existing rows above the maximum until they are removed", async ({ page }) => {
  await page.goto("/panel/pages/row-over-maximum");

  const field = page.locator(".k-table-field");
  const rows = field.locator("tbody tr:has(.k-table-cell)");
  await expect(rows).toHaveCount(2);
  await expect(field.getByRole("button", { name: "Row", exact: true })).toHaveCount(0);
  await expect(rows.first().locator("[contenteditable=true]").first()).toHaveText("First");
  await rows.last().getByRole("button", { name: "Options", exact: true }).click();
  await page.locator("dialog.k-dropdown-content[open]").getByRole("button", { name: "Delete", exact: true }).click();
  await page.locator("form.k-dialog").filter({ hasText: "Do you really want to delete this row?" }).getByRole("button", { name: "Delete", exact: true }).click();
  await expect(rows).toHaveCount(1);
  await expect(field.getByRole("button", { name: "Row", exact: true })).toHaveCount(0);
});

test("blocks saving an oversized table until both maximums are met", async ({ page }) => {
  await page.goto("/panel/pages/both-over-maximum");

  const field = page.locator(".k-table-field");
  const columns = field.locator("thead .k-table-header");
  const rows = field.locator("tbody tr:has(.k-table-cell)");
  const save = page.getByRole("button", { name: "Save", exact: true });
  const invalid = field.locator(".k-label-invalid");
  await expect(invalid).toBeVisible();
  await columns.first().locator("input").fill("Updated");
  await save.click();

  const error = page.getByRole("dialog").filter({ hasText: "Please, fix the following issues:" });
  await expect(error).toContainText("The maximum number of columns is 1.");
  await expect(error).toContainText("The maximum number of rows is 1.");
  await page.keyboard.press("Escape");
  await expect(error).toBeHidden();

  await columns.last().getByRole("button", { name: "Options", exact: true }).click();
  await page.locator("dialog.k-dropdown-content[open]").getByRole("button", { name: "Delete", exact: true }).click();
  await page.locator("form.k-dialog").filter({ hasText: "Do you really want to delete this column?" }).getByRole("button", { name: "Delete", exact: true }).click();
  await rows.last().getByRole("button", { name: "Options", exact: true }).click();
  await page.locator("dialog.k-dropdown-content[open]").getByRole("button", { name: "Delete", exact: true }).click();
  await page.locator("form.k-dialog").filter({ hasText: "Do you really want to delete this row?" }).getByRole("button", { name: "Delete", exact: true }).click();
  await expect(invalid).toBeHidden();
  await save.click();
  await expect(save).toBeDisabled();
  await page.reload();
  await expect(columns).toHaveCount(1);
  await expect(rows).toHaveCount(1);
  await expect(columns.first().locator("input")).toHaveValue("Updated");
});

test("can clear an existing table when zero columns are allowed and rows have a minimum", async ({ page }) => {
  await page.goto("/panel/pages/zero-columns-min-rows-over");

  const field = page.locator(".k-table-field");
  await field.locator(".k-button-group").getByRole("button", { name: "Options", exact: true }).click();
  await page.locator("dialog.k-dropdown-content[open]").getByRole("button", { name: "Delete all", exact: true }).click();
  await page.locator("form.k-dialog").filter({ hasText: "Do you really want to delete all entries?" }).getByRole("button", { name: "Delete", exact: true }).click();
  await expect(field.locator(".k-empty")).toContainText("No columns yet");
  const save = page.getByRole("button", { name: "Save", exact: true });
  await save.click();
  await expect(save).toBeDisabled();
  await page.reload();
  await expect(field.locator(".k-empty")).toContainText("No columns yet");
});

test("respects a maximum of zero rows without headers", async ({ page }) => {
  await page.goto("/panel/pages/zero-rows");

  const field = page.locator(".k-table-field");
  await field.getByRole("button", { name: "Column", exact: true }).click();
  await expect(field.locator("thead .k-table-header")).toHaveCount(1);
  await expect(field.getByRole("button", { name: "Row", exact: true })).toHaveCount(0);
});

test("adjusts imported rows to configured limits", async ({ page }) => {
  await page.goto("/panel/pages/row-limits");

  const field = page.locator(".k-table-field");
  const rows = field.locator("tbody tr:has(.k-table-cell)");
  const file = field.locator("input[type=file]");
  const dialog = page.locator("form.k-dialog").filter({ hasText: "Importing this CSV file will replace all existing table contents." });
  await file.setInputFiles({
    name: "many.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("Name\nOne\nTwo\nThree"),
  });
  await dialog.getByRole("button", { name: "Import CSV", exact: true }).click();
  await expect(rows).toHaveCount(2);
  await expect(rows.last().locator("[contenteditable=true]")).toHaveText(["Two"]);

  await file.setInputFiles({
    name: "few.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("Name"),
  });
  await dialog.getByRole("button", { name: "Import CSV", exact: true }).click();
  await expect(rows).toHaveCount(1);
  await expect(rows.first().locator("[contenteditable=true]")).toHaveText([""]);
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
  await expect(field.locator("thead tr.k-draggable, tbody.k-draggable")).toHaveCount(0);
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

for (const [fixture, columnIndex, rowIndex, columnDrag, rowDrag] of [
  ["example", true, true, true, true],
  [
    "index-columns",
    true,
    false,
    true,
    false,
  ],
  ["index-rows", false, true, false, true],
  ["noindex", false, false, false, false],
  ["unsortable", true, true, false, false],
  [
    "index-columns-sortable-rows",
    true,
    false,
    false,
    false,
  ],
  [
    "index-rows-sortable-columns",
    false,
    true,
    false,
    false,
  ],
]) {
  test(`shows indexes and drag handles for ${fixture}`, async ({ page }) => {
    await page.goto(`/panel/pages/${fixture}`);

    const field = page.locator(".k-table-field");
    const headers = field.locator("thead .k-table-header");
    const rows = field.locator("tbody tr:has(.k-table-cell)");
    await expect(headers.locator(".k-table-column-index")).toHaveCount(columnIndex ? 2 : 0);
    await expect(rows.locator(".k-table-index")).toHaveCount(rowIndex ? 2 : 0);
    await expect(headers.locator(".k-table-sort-handle")).toHaveCount(columnDrag ? 2 : 0);
    await expect(rows.locator(".k-table-sort-handle")).toHaveCount(rowDrag ? 2 : 0);
    const numberedPlaceholder = !columnIndex && rowIndex;
    await expect(headers.nth(0).locator("input")).toHaveAttribute("placeholder", numberedPlaceholder ? "Column 1" : "Column");
    await expect(headers.nth(1).locator("input")).toHaveAttribute("placeholder", numberedPlaceholder ? "Column 2" : "Column");

    if (columnIndex) {
      const first = headers.first();
      const number = first.locator(".k-table-column-index");
      await expect(headers.locator(".k-table-column-index")).toHaveText(["A", "B"]);
      await first.hover();
      if (columnDrag) {
        await expect(number).toBeHidden();
        await expect(first.locator(".k-table-sort-handle")).toBeVisible();
      } else {
        await expect(number).toBeVisible();
      }
    }
    if (rowIndex) {
      await expect(rows.locator(".k-table-index")).toHaveText(["1", "2"]);
    }
  });
}

test("labels columns alphabetically beyond Z", async ({ page }) => {
  await page.goto("/panel/pages/column-labels");

  const indexes = page.locator(".k-table-field thead .k-table-column-index");
  await expect(indexes).toHaveCount(28);
  await expect(indexes.nth(0)).toHaveText("A");
  await expect(indexes.nth(25)).toHaveText("Z");
  await expect(indexes.nth(26)).toHaveText("AA");
  await expect(indexes.nth(27)).toHaveText("AB");

  for (const index of [0, 26]) {
    const header = page.locator(".k-table-field thead .k-table-header").nth(index);
    const control = header.locator(".k-table-column-control");
    const title = header.locator("input");
    await control.scrollIntoViewIfNeeded();
    await page.mouse.move(0, 0);
    const before = await control.boundingBox();
    const titleBefore = await title.boundingBox();
    expect(before).not.toBeNull();
    expect(titleBefore).not.toBeNull();
    await header.hover();
    await expect(header.locator(".k-table-sort-handle")).toBeVisible();
    const after = await control.boundingBox();
    const titleAfter = await title.boundingBox();
    expect(after).not.toBeNull();
    expect(titleAfter).not.toBeNull();
    expect(Math.abs(after.width - before.width)).toBeLessThan(0.5);
    expect(Math.abs(titleAfter.x - titleBefore.x)).toBeLessThan(0.5);
  }
});

test("colors column indexes and titles according to header settings", async ({ page }) => {
  for (const [fixture, titleSelector, titleColor] of [
    [
      "example",
      "input",
      "rgb(30, 30, 30)",
    ],
    [
      "headerless",
      ".k-text",
      "rgb(100, 100, 100)",
    ],
  ]) {
    await page.goto(`/panel/pages/${fixture}`);
    await page.mouse.move(0, 0);

    const header = page.locator(".k-table-field thead .k-table-header").first();
    await header.evaluate((element) => {
      element.style.setProperty("--color-text", "rgb(30, 30, 30)");
      element.style.setProperty("--color-text-dimmed", "rgb(100, 100, 100)");
    });
    await expect(header.locator(".k-table-column-index")).toHaveCSS("color", "rgb(100, 100, 100)");
    await expect(header.locator(titleSelector)).toHaveCSS("color", titleColor);
  }
});

test("hides header numbers when headers are disabled", async ({ page }) => {
  for (const fixture of ["headerless", "headerless-noindex"]) {
    await page.goto(`/panel/pages/${fixture}`);
    await expect(page.locator(".k-table-field thead .k-table-header .k-text")).toHaveText(["Column", "Column"]);
  }
});

for (const [fixture, hasRowIndex, highlightPosition] of [
  ["example", true, true],
  ["index-columns", false, false],
  ["index-rows", true, false],
  ["noindex", false, false],
]) {
  test(`highlights the focused cell position: ${fixture}`, async ({ page }) => {
    await page.goto(`/panel/pages/${fixture}`);

    const field = page.locator(".k-table-field");
    const table = field.locator(".k-table");
    const headers = field.locator("thead .k-table-header");
    const rows = field.locator("tbody tr:has(.k-table-cell)");
    const background = /^linear-gradient\(rgb\(48, 96, 144\), rgb\(48, 96, 144\)\)(?:, none)?$/;
    await table.evaluate(element => element.style.setProperty("--table-color-hover", "rgb(48, 96, 144)"));

    await rows.nth(1).locator(".k-table-cell").nth(1).locator("[contenteditable=true]").click();
    await page.mouse.move(0, 0);
    await expect(headers.nth(1)).toHaveCSS("background-image", highlightPosition ? background : "none");
    await expect(headers.nth(0)).toHaveCSS("background-image", "none");
    for (const cell of await rows.locator(".k-table-cell, .k-table-options-column").all()) {
      await expect(cell).toHaveCSS("background-image", "none");
    }
    if (hasRowIndex) {
      await expect(rows.nth(0).locator(".k-table-index-column")).toHaveCSS("background-image", "none");
      await expect(rows.nth(1).locator(".k-table-index-column")).toHaveCSS("background-image", highlightPosition ? background : "none");
    }

    await rows.nth(0).locator(".k-table-cell").nth(0).locator("[contenteditable=true]").click();
    await page.mouse.move(0, 0);
    await expect(headers.nth(0)).toHaveCSS("background-image", highlightPosition ? background : "none");
    await expect(headers.nth(1)).toHaveCSS("background-image", "none");
    if (hasRowIndex) {
      await expect(rows.nth(0).locator(".k-table-index-column")).toHaveCSS("background-image", highlightPosition ? background : "none");
      await expect(rows.nth(1).locator(".k-table-index-column")).toHaveCSS("background-image", "none");
    }
    await expect(rows.nth(0).locator(".k-table-cell").nth(0)).toHaveCSS("background-image", "none");
    await expect(rows.nth(0).locator(".k-table-cell").nth(1)).toHaveCSS("background-image", "none");
    await expect(rows.nth(1).locator(".k-table-cell").nth(0)).toHaveCSS("background-image", "none");
    await expect(rows.nth(1).locator(".k-table-cell").nth(1)).toHaveCSS("background-image", "none");
    await field.getByRole("button", { name: "Column", exact: true }).focus();
    await expect(field.locator(".k-table-focus-position")).toHaveCount(0);
    await expect(headers.nth(0)).toHaveCSS("background-image", "none");
    if (hasRowIndex) {
      await expect(rows.nth(0).locator(".k-table-index-column")).toHaveCSS("background-image", "none");
    }
    await expect(rows.nth(0).locator(".k-table-cell").nth(0)).toHaveCSS("background-image", "none");
  });
}

test("hides move actions when sorting is disabled", async ({ page }) => {
  for (const name of ["unsortable", "noindex-unsortable"]) {
    await page.goto(`/panel/pages/${name}`);

    const field = page.locator(".k-table-field");
    await expect(field.locator(".k-table-sort-handle")).toHaveCount(0);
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

for (const fixture of ["example", "index-columns"]) {
  test(`shows column handles when hovering cells: ${fixture}`, async ({ page }) => {
    await page.goto(`/panel/pages/${fixture}`);

    const field = page.locator(".k-table-field");
    const headers = field.locator("thead .k-table-header");
    const rows = field.locator("tbody tr:has(.k-table-cell)");
    const firstHandle = headers.nth(0).locator(".k-table-sort-handle");
    const secondHandle = headers.nth(1).locator(".k-table-sort-handle");

    await rows.nth(0).locator(".k-table-cell").nth(0).hover();
    await expect(firstHandle).toBeVisible();
    await expect(headers.nth(0).locator(".k-table-column-index")).toBeHidden();
    await expect(secondHandle).toBeHidden();

    await rows.nth(1).locator(".k-table-cell").nth(1).hover();
    await expect(firstHandle).toBeHidden();
    await expect(headers.nth(0).locator(".k-table-column-index")).toBeVisible();
    await expect(secondHandle).toBeVisible();

    await page.mouse.move(0, 0);
    await expect(secondHandle).toBeHidden();
    await expect(headers.nth(1).locator(".k-table-column-index")).toBeVisible();

    await moveWithKeyboard(
      page,
      headers.first().getByRole("button", { name: "Options", exact: true }),
      "Move right",
      "Move left",
    );
    await expect(headers.nth(1).locator("input")).toHaveValue("Name");
    await rows.first().locator(".k-table-cell").nth(1).hover();
    await expect(firstHandle).toBeHidden();
    await expect(secondHandle).toBeVisible();
  });
}

for (const [fixture, axis, hasIndex] of [
  ["sortable-columns", "columns", true],
  ["sortable-rows", "rows", true],
  ["noindex-sortable-columns", "columns", false],
  ["noindex-sortable-rows", "rows", false],
]) {
  test(`limits sorting to ${axis}: ${fixture}`, async ({ page }) => {
    await page.goto(`/panel/pages/${fixture}`);

    const field = page.locator(".k-table-field");
    const headers = field.locator("thead .k-table-header");
    const rows = field.locator("tbody tr:has(.k-table-cell)");
    const columnSorting = axis === "columns";
    await expect(headers.locator(".k-table-sort-handle")).toHaveCount(columnSorting && hasIndex
      ? 2
      : 0);
    await expect(rows.locator(".k-table-sort-handle")).toHaveCount(!columnSorting && hasIndex
      ? 2
      : 0);
    await expect(field.locator("thead tr.k-draggable")).toHaveCount(columnSorting && hasIndex
      ? 1
      : 0);
    await expect(field.locator("tbody.k-draggable")).toHaveCount(!columnSorting && hasIndex
      ? 1
      : 0);

    const blocked = columnSorting
      ? rows.first()
      : headers.first();
    await blocked.getByRole("button", { name: "Options", exact: true }).click();
    const menu = page.locator("dialog.k-dropdown-content[open]");
    await expect(menu.getByRole("button", { name: /^Move (left|right|up|down)$/ })).toHaveCount(0);
    await page.keyboard.press("Escape");

    const enabled = columnSorting
      ? headers.first()
      : rows.first();
    await moveWithKeyboard(
      page,
      enabled.getByRole("button", { name: "Options", exact: true }),
      columnSorting ? "Move right" : "Move down",
      columnSorting ? "Move left" : "Move up",
    );
    const firstRow = rows.first().locator(".k-table-cell [contenteditable=true]");
    await expect(firstRow).toHaveText(columnSorting
      ? ["Details", "First"]
      : ["Second", "More details"]);
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
    await page.reload();
    await expect(firstRow).toHaveText(columnSorting
      ? ["Details", "First"]
      : ["Second", "More details"]);
  });
}

test("does not enable sorting on a disabled field", async ({ page }) => {
  await page.goto("/panel/pages/disabled-sortable-columns");

  const field = page.locator(".k-table-field");
  await expect(field.locator(".k-table-sort-handle")).toHaveCount(0);
  await expect(field.locator(".k-draggable")).toHaveCount(0);
});

for (const [fixture, axis] of [
  ["sortable-columns", "column"],
  ["sortable-rows", "row"],
  ["index-columns", "column"],
  ["index-rows", "row"],
]) {
  test(`drags the enabled ${axis} axis: ${fixture}`, async ({ page }) => {
    await page.goto(`/panel/pages/${fixture}`);

    const field = page.locator(".k-table-field");
    const isColumn = axis === "column";
    const items = isColumn
      ? field.locator("thead .k-table-header")
      : field.locator("tbody tr:has(.k-table-cell)");
    await waitForSortable(page, isColumn
      ? ".k-table-field thead tr.k-draggable"
      : ".k-table-field tbody.k-draggable");
    const handle = items.first().locator(".k-table-sort-handle");
    await items.first().hover();
    await handle.hover();
    const start = await handle.boundingBox();
    const target = await items.nth(1).boundingBox();
    expect(start).not.toBeNull();
    expect(target).not.toBeNull();
    const x = start.x + start.width / 2;
    const y = start.y + start.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + (isColumn ? 15 : 0), y + (isColumn ? 0 : 15), { steps: 5 });
    await expect(field.locator(isColumn ? ".k-table-column-ghost-outline" : ".k-table-row-ghost-outline")).toBeVisible();
    await page.mouse.move(
      isColumn
        ? target.x + target.width * 0.8
        : x,
      isColumn
        ? y
        : target.y + target.height * 0.8,
      { steps: 20 },
    );
    await page.mouse.up();

    const firstRow = field.locator("tbody tr:has(.k-table-cell)").first().locator("[contenteditable=true]");
    await expect(firstRow).toHaveText(isColumn
      ? ["Details", "First"]
      : ["Second", "More details"]);
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
    await page.reload();
    await expect(firstRow).toHaveText(isColumn
      ? ["Details", "First"]
      : ["Second", "More details"]);
  });
}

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

for (const type of ["column", "row"]) {
  test(`hides the writer toolbar while dragging a ${type}`, async ({ page }) => {
    const toolbarErrors = [];
    page.on("pageerror", (error) => {
      if (error.message.includes("getBoundingClientRect")) {
        toolbarErrors.push(error.message);
      }
    });
    page.on("console", (message) => {
      if (message.type() === "error" && message.text().includes("getBoundingClientRect")) {
        toolbarErrors.push(message.text());
      }
    });
    await page.goto("/panel/pages/example");

    const field = page.locator(".k-table-field");
    const rows = field.locator("tbody tr");
    const cell = rows.nth(1).locator(".k-table-cell").nth(1);
    const editor = cell.locator("[contenteditable=true]");
    const toolbar = cell.locator(".k-writer-toolbar");
    const items = type === "column"
      ? field.locator("thead .k-table-header")
      : rows;
    const dragged = items.first();
    const handle = dragged.locator(".k-table-sort-handle");

    await waitForSortable(page, type === "column"
      ? ".k-table-field thead tr.k-draggable"
      : ".k-table-field tbody.k-draggable");
    await dragged.hover();
    await handle.hover();
    await editor.click();
    await page.keyboard.press("ControlOrMeta+a");
    await expect(toolbar).toBeVisible();

    for (let attempt = 0; attempt < 2; attempt++) {
      await dragged.hover();
      await handle.hover();
      const start = await handle.boundingBox();
      const target = await items.nth(1).boundingBox();
      expect(start).not.toBeNull();
      expect(target).not.toBeNull();
      const x = start.x + start.width / 2;
      const y = start.y + start.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      if (attempt === 0) {
        await expect(toolbar).toBeVisible();
      }
      await page.mouse.move(
        type === "column"
          ? x + 15
          : x,
        type === "row"
          ? y + 15
          : y,
        { steps: 5 },
      );
      await expect(field.locator(`.k-table-${type}-ghost-outline`)).toBeVisible();
      await expect(field.locator(".k-writer-toolbar:visible")).toHaveCount(0);
      await page.mouse.move(
        type === "column"
          ? target.x + target.width * 0.8
          : x,
        type === "row"
          ? target.y + target.height * 0.8
          : y,
        { steps: 20 },
      );
      await page.mouse.up();

      await expect(field.locator(".k-table")).toHaveAttribute("data-dragging", "false");
      await expect(rows.first().locator("[contenteditable=true]")).toHaveText(attempt === 1
        ? ["First", "Details"]
        : type === "column"
          ? ["Details", "First"]
          : ["Second", "More details"]);
      await expect(field.locator(".k-writer-toolbar:visible")).toHaveCount(0);
    }

    await editor.click();
    await page.keyboard.press("ControlOrMeta+a");
    await expect(toolbar).toBeVisible();
    expect(toolbarErrors).toEqual([]);
  });
}

test("hides column sort handles while dragging a row", async ({ page }) => {
  await page.goto("/panel/pages/example");

  const field = page.locator(".k-table-field");
  const header = field.locator("thead .k-table-header").first();
  const columnHandle = header.locator(".k-table-sort-handle");
  const columnIndex = header.locator(".k-table-column-index");
  const row = field.locator("tbody tr").first();
  const rowHandle = row.locator(".k-table-sort-handle");

  await waitForSortable(page, ".k-table-field tbody.k-draggable");
  await header.hover();
  await expect(columnHandle).toBeVisible();
  await expect(columnIndex).toBeHidden();
  const target = await header.boundingBox();
  await row.hover();
  await rowHandle.hover();
  const start = await rowHandle.boundingBox();
  expect(start).not.toBeNull();
  expect(target).not.toBeNull();

  const x = start.x + start.width / 2;
  const y = start.y + start.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 15, { steps: 5 });
  await expect(field.locator(".k-table-row-ghost-outline")).toBeVisible();
  await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 10 });
  await expect.poll(() => header.evaluate(element => element.matches(":hover"))).toBe(true);
  await expect(columnHandle).toBeHidden();
  await expect(columnIndex).toBeVisible();
  await page.mouse.up();

  await expect(columnHandle).toBeVisible();
  await expect(columnIndex).toBeHidden();
});

test("hides row sort handles while dragging a column", async ({ page }) => {
  await page.goto("/panel/pages/example");

  const field = page.locator(".k-table-field");
  const header = field.locator("thead .k-table-header").first();
  const columnHandle = header.locator(".k-table-sort-handle");
  const row = field.locator("tbody tr").nth(1);
  const rowHandle = row.locator(".k-table-sort-handle");
  const rowIndex = row.locator(".k-table-index");

  await waitForSortable(page, ".k-table-field thead tr.k-draggable");
  await row.hover();
  await expect(rowHandle).toBeVisible();
  await expect(rowIndex).toBeHidden();
  const target = await row.boundingBox();
  await header.hover();
  await columnHandle.hover();
  const start = await columnHandle.boundingBox();
  expect(start).not.toBeNull();
  expect(target).not.toBeNull();

  const x = start.x + start.width / 2;
  const y = start.y + start.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 15, y, { steps: 5 });
  await expect(field.locator(".k-table-column-ghost-outline")).toBeVisible();
  await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 10 });
  await expect.poll(() => row.evaluate(element => element.matches(":hover"))).toBe(true);
  await expect(rowHandle).toBeHidden();
  await expect(rowIndex).toBeVisible();
  await page.mouse.up();

  await expect(rowHandle).toBeVisible();
  await expect(rowIndex).toBeHidden();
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
