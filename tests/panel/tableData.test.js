import assert from "node:assert/strict";
import { test } from "node:test";
import { moveColumn, moveRow, normalizeTable } from "../../src/panel/table/tableData.js";

test("normalizes uneven rows and null cells to a shared width", () => {
  const rows = [
    ["Header"],
    ["A", null, "C"],
    ["D", "E"],
  ];

  assert.deepEqual(normalizeTable(rows, 2), [
    ["Header", "", ""],
    ["A", "", "C"],
    ["D", "E", ""],
  ]);
});

test("keeps an empty table empty rather than creating columns", () => {
  assert.deepEqual(normalizeTable([], 2), []);
  assert.deepEqual(normalizeTable([[]], 2), []);
});

test("pads an existing table to its configured minimum", () => {
  const rows = [
    ["Header"],
  ];
  const expected = [
    ["Header", "", ""],
  ];
  assert.deepEqual(normalizeTable(rows, 3), expected);
});

test("moves a column across every row without replacing the rows", () => {
  const header = ["H1", "H2", "H3"];
  const row = ["A", "B", "C"];
  const table = [header, row];

  moveColumn(table, 0, 2);

  assert.deepEqual(table, [
    ["H2", "H3", "H1"],
    ["B", "C", "A"],
  ]);
  assert.strictEqual(table[0], header);
  assert.strictEqual(table[1], row);
});

test("moves a row without replacing it", () => {
  const first = ["A"];
  const second = ["B"];
  const table = [first, second];

  moveRow(table, 0, 1);

  assert.deepEqual(table, [
    ["B"],
    ["A"],
  ]);
  assert.strictEqual(table[0], second);
  assert.strictEqual(table[1], first);
});
