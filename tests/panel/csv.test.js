import assert from "node:assert/strict";
import { test } from "node:test";
import { parseCsv, prepareCsvTable } from "../../src/panel/table/csv.js";

test("parses semicolon CSV with a BOM, quoted delimiters, and multiline cells", () => {
  const csv = "\uFEFFName;Notes\r\n\"Alpha; beta\";\"Line 1\r\nLine \"\"2\"\"\"\r\n";

  assert.deepEqual(parseCsv(csv), [
    ["Name", "Notes"],
    ["Alpha; beta", "Line 1\nLine \"2\""],
  ]);
});

test("parses comma CSV with quoted commas and empty trailing cells", () => {
  assert.deepEqual(parseCsv("Name,Notes\n\"Hello, world\",\n"), [
    ["Name", "Notes"],
    ["Hello, world", ""],
  ]);
});

test("prepares headers and cells while truncating and padding columns", () => {
  const rows = [
    ["First\nLine", "Title", "Extra"],
    ["<x> &", "line 1\nline 2"],
    ["last"],
  ];

  assert.deepEqual(prepareCsvTable(rows, true, 2, 2), {
    table: [
      ["First Line", "Title"],
      ["&lt;x&gt; &amp;", "line 1<br>line 2"],
      ["last", ""],
    ],
    truncated: true,
    columnsPadded: false,
    rowsTruncated: false,
    rowsPadded: false,
  });
});

test("prepares the first row as data when headers are disabled", () => {
  assert.deepEqual(prepareCsvTable([
    ["one\ntwo"],
  ], false, 2, 4), {
    table: [
      ["one<br>two", ""],
    ],
    truncated: false,
    columnsPadded: true,
    rowsTruncated: false,
    rowsPadded: false,
  });
});

test("imports all columns when no column limits are configured", () => {
  const row = Array.from({ length: 10 }, (_, index) => `Column ${index + 1}`);

  assert.deepEqual(prepareCsvTable([row], true, null, null), {
    table: [row],
    truncated: false,
    columnsPadded: false,
    rowsTruncated: false,
    rowsPadded: false,
  });
});

test("imports an empty table when the column maximum is zero", () => {
  const rows = [
    ["Header"],
    ["Value"],
  ];

  assert.deepEqual(prepareCsvTable(rows, true, null, 0), {
    table: [],
    truncated: true,
    columnsPadded: false,
    rowsTruncated: false,
    rowsPadded: false,
  });
  assert.throws(() => prepareCsvTable(rows, true, null, 0, 1), RangeError);
});

test("pads data rows to the minimum without counting the header", () => {
  const rows = [
    ["Name"],
    ["First"],
  ];

  assert.deepEqual(prepareCsvTable(rows, true, 0, 8, 3, 5), {
    table: [
      ["Name"],
      ["First"],
      [""],
      [""],
    ],
    truncated: false,
    columnsPadded: false,
    rowsTruncated: false,
    rowsPadded: true,
  });
});

test("truncates data rows to the maximum with or without headers", () => {
  const rows = [
    ["First"],
    ["Second"],
    ["Third"],
  ];

  assert.deepEqual(prepareCsvTable(rows, true, 0, 8, null, 1), {
    table: [
      ["First"],
      ["Second"],
    ],
    truncated: false,
    columnsPadded: false,
    rowsTruncated: true,
    rowsPadded: false,
  });
  assert.deepEqual(prepareCsvTable(rows, false, 0, 8, null, 0), {
    table: [],
    truncated: false,
    columnsPadded: false,
    rowsTruncated: true,
    rowsPadded: false,
  });
});
