import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

export default async function setup() {
  const port = "4173";
  const token = process.env.KIRBY_BROWSER_TOKEN;

  if (!/^[a-f0-9]{64}$/.test(token ?? "")) {
    throw new Error("Missing browser fixture token.");
  }

  const root = mkdtempSync(join(tmpdir(), "kirby-table-browser-"));
  const router = fileURLToPath(new URL("./fixture.php", import.meta.url));
  let server;
  let serverClosed;

  try {
    mkdirSync(join(root, "content", "example"), { recursive: true });
    mkdirSync(join(root, "site", "blueprints", "pages"), { recursive: true });
    writeFileSync(join(root, "content", "site.txt"), "Title: Browser fixture\n");
    writeFileSync(join(root, "content", "example", "default.txt"), [
      "Title: Example",
      "",
      "----",
      "",
      "Table: [[\"Name\",\"Description\"],[\"First\",\"Details\"],[\"Second\",\"More details\"]]",
      "",
    ].join("\n"));
    writeFileSync(join(root, "site", "blueprints", "pages", "default.yml"), [
      "title: Example",
      "fields:",
      "  table:",
      "    label: Table",
      "    type: table",
      "",
    ].join("\n"));

    for (const [name, settings, empty, fixtureTable] of [
      [
        "empty",
        [],
        true,
      ],
      [
        "empty-headerless",
        ["headers: false"],
        true,
      ],
      [
        "empty-minimum",
        ["minColumns: 3"],
        true,
      ],
      [
        "below-column-minimum",
        ["minColumns: 3"],
      ],
      [
        "both-minimums",
        ["minColumns: 2", "minRows: 2"],
      ],
      [
        "headerless-both-minimums",
        ["headers: false", "minColumns: 2", "minRows: 2"],
      ],
      [
        "required-both-minimums",
        ["required: true", "minColumns: 2", "minRows: 2"],
      ],
      [
        "required-min-columns",
        ["required: true", "minColumns: 2"],
      ],
      [
        "required-min-rows",
        ["required: true", "minRows: 1"],
      ],
      [
        "required-zero-min-columns",
        ["required: true", "minColumns: 0"],
      ],
      [
        "required-max-columns",
        ["required: true", "maxColumns: 2"],
      ],
      [
        "required-zero-max-rows",
        ["required: true", "maxRows: 0"],
      ],
      [
        "required-no-limits",
        ["required: true"],
      ],
      [
        "empty-both-minimums",
        ["minColumns: 2", "minRows: 3"],
        true,
      ],
      [
        "empty-row-minimum",
        ["minRows: 2"],
        true,
      ],
      [
        "empty-headerless-minimums",
        ["headers: false", "minColumns: 2", "minRows: 2"],
        true,
      ],
      [
        "empty-headerless-required",
        [
          "headers: false",
          "required: true",
          "minColumns: 2",
          "minRows: 2",
        ],
        true,
      ],
      [
        "empty-zero-minimum",
        ["minColumns: 0", "minRows: 2"],
        true,
      ],
      [
        "empty-disabled-minimums",
        ["disabled: true", "minColumns: 2", "minRows: 2"],
        true,
      ],
      [
        "disabled-invalid-limits",
        ["disabled: true", "minColumns: 3", "maxRows: 1"],
      ],
      [
        "row-limits",
        ["minRows: 1", "maxRows: 2"],
      ],
      [
        "row-over-maximum",
        ["maxRows: 1"],
      ],
      [
        "both-over-maximum",
        ["maxColumns: 1", "maxRows: 1"],
      ],
      [
        "zero-columns-min-rows-over",
        ["maxColumns: 0", "minRows: 1"],
      ],
      [
        "zero-rows",
        ["headers: false", "maxRows: 0"],
        true,
      ],
      [
        "column-limit",
        ["maxColumns: 2"],
      ],
      [
        "zero-columns",
        ["maxColumns: 0"],
        true,
      ],
      [
        "zero-columns-min-rows",
        ["maxColumns: 0", "minRows: 1"],
        true,
      ],
      [
        "headerless",
        ["headers: false"],
      ],
      [
        "headerless-noindex",
        ["headers: false", "index: false"],
      ],
      [
        "paginated",
        ["limit: 2"],
        false,
        "[[\"Name\",\"Description\"],[\"One\",\"1\"],[\"Two\",\"2\"],[\"Three\",\"3\"],[\"Four\",\"4\"],[\"Five\",\"5\"]]",
      ],
      [
        "paginated-single",
        ["limit: 1"],
      ],
      [
        "paginated-prepend",
        ["limit: 1", "prepend: rows"],
      ],
      [
        "paginated-headerless",
        ["headers: false", "limit: 1"],
      ],
      [
        "paginated-unsortable",
        ["limit: 1", "sortable: false"],
      ],
      [
        "prepend-false",
        ["prepend: false"],
      ],
      [
        "prepend-both",
        ["prepend: true"],
      ],
      [
        "prepend-columns",
        ["prepend: columns"],
      ],
      [
        "prepend-rows",
        ["prepend: rows"],
      ],
      [
        "prepend-headerless",
        ["headers: false", "prepend: true"],
      ],
      [
        "empty-prepend-headerless",
        ["headers: false", "prepend: true"],
        true,
      ],
      [
        "unsortable",
        ["sortable: false"],
      ],
      [
        "sortable-columns",
        ["sortable: columns"],
      ],
      [
        "sortable-rows",
        ["sortable: rows"],
      ],
      [
        "noindex-sortable-columns",
        ["index: false", "sortable: columns"],
      ],
      [
        "noindex-sortable-rows",
        ["index: false", "sortable: rows"],
      ],
      [
        "index-columns",
        ["index: columns"],
      ],
      [
        "index-rows",
        ["index: rows"],
      ],
      [
        "column-labels",
        [],
        false,
        JSON.stringify([
          Array.from({ length: 28 }, (_, index) => `Column ${index + 1}`),
        ]),
      ],
      [
        "index-columns-sortable-rows",
        ["index: columns", "sortable: rows"],
      ],
      [
        "index-rows-sortable-columns",
        ["index: rows", "sortable: columns"],
      ],
      [
        "disabled-sortable-columns",
        ["disabled: true", "sortable: columns"],
      ],
      [
        "noindex",
        ["index: false"],
      ],
      [
        "noindex-unsortable",
        ["index: false", "sortable: false"],
      ],
    ]) {
      mkdirSync(join(root, "content", name), { recursive: true });
      writeFileSync(join(root, "content", name, `${name}.txt`), [
        `Title: ${name}`,
        "",
        "----",
        "",
        `Table: ${fixtureTable ?? (empty ? "[]" : "[[\"Name\",\"Description\"],[\"First\",\"Details\"],[\"Second\",\"More details\"]]")}`,
        "",
      ].join("\n"));
      writeFileSync(join(root, "site", "blueprints", "pages", `${name}.yml`), [
        `title: ${name}`,
        "fields:",
        "  table:",
        "    label: Table",
        "    type: table",
        ...settings.map(setting => `    ${setting}`),
        "",
      ].join("\n"));
    }

    server = spawn("php", [
      "-S",
      `127.0.0.1:${port}`,
      "-t",
      root,
      router,
    ], {
      env: {
        ...process.env,
        FIXTURE_PORT: port,
        FIXTURE_TOKEN: token,
        FIXTURE_ROOT: root,
      },
      stdio: ["ignore", "ignore", "pipe"],
    });

    let serverError;
    server.on("error", error => serverError = error);
    serverClosed = new Promise((resolve) => {
      server.once("close", resolve);
    });
    const exited = serverClosed.then((code) => {
      throw serverError ?? new Error(`Fixture server exited with code ${code}`);
    });
    const started = new Promise((resolve) => {
      let output = "";
      server.stderr.on("data", (chunk) => {
        process.stderr.write(chunk);
        output = (output + chunk.toString()).slice(-1024);
        if (output.includes("Development Server") && output.includes("started"))
          resolve();
      });
    });
    let timeout;
    try {
      await Promise.race([
        started,
        exited,
        new Promise((resolve, reject) => {
          timeout = setTimeout(() => reject(new Error("The browser fixture did not start.")), 30000);
        }),
      ]);
    } finally {
      clearTimeout(timeout);
    }

    const response = await fetch(`http://127.0.0.1:${port}/__fixture_ready`, {
      headers: { "X-Fixture-Token": token },
      signal: AbortSignal.timeout(5000),
    });
    if (response.status !== 204 || response.headers.get("x-fixture-ready") !== token) {
      throw new Error("Unexpected browser fixture readiness response.");
    }
  } catch (error) {
    if (server?.pid && server.exitCode === null && server.signalCode === null) {
      server.kill();
    }
    if (serverClosed)
      await serverClosed;
    rmSync(root, { recursive: true, force: true });
    throw error;
  }

  return async () => {
    if (server.exitCode === null && server.signalCode === null) {
      server.kill();
    }
    await serverClosed;
    rmSync(root, { recursive: true, force: true });
  };
}
