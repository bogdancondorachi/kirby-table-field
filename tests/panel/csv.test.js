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
  });
});
