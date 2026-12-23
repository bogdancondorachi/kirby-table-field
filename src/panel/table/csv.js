function toPlainText(value) {
  const html = String(value ?? "").replace(/<br\s*\/?>/gi, "\n");
  const doc = new DOMParser().parseFromString(html, "text/html");

  return (doc.body.textContent ?? "").replace(/\u00A0/g, " ");
}

function escapeCsvCell(cell) {
  const value = toPlainText(cell);

  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, "\"\"")}"`;
  }

  return value;
}

export function serializeCsv(table) {
  return table
    .map(row => row.map(cell => escapeCsvCell(cell)).join(","))
    .join("\r\n");
}

export function fromPlainText(value, isHeader = false) {
  const text = String(value ?? "");

  if (isHeader) {
    return text.replace(/\n+/g, " ");
  }

  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\n/g, "<br>");
}

export function parseCsv(text) {
  const content = text.replace(/^\uFEFF/, "");

  if (content.trim() === "") {
    return [];
  }

  // Auto-detect comma vs semicolon delimiter from the first row outside quotes
  let commas = 0;
  let semicolons = 0;
  let inQuotes = false;

  for (let i = 0; i < content.length; i++) {
    const char = content[i];

    if (char === "\"") {
      if (inQuotes && content[i + 1] === "\"") {
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (!inQuotes) {
      if (char === "\r" || char === "\n") {
        break;
      }
      if (char === ",") {
        commas++;
      } else if (char === ";") {
        semicolons++;
      }
    }
  }

  const delimiter = semicolons > commas
    ? ";"
    : ",";
  const rows = [];
  let row = [];
  let cell = "";
  inQuotes = false;

  for (let i = 0; i < content.length; i++) {
    const char = content[i];
    const next = content[i + 1];

    if (inQuotes) {
      if (char === "\"") {
        if (next === "\"") {
          cell += "\"";
          i++;
        } else {
          inQuotes = false;
        }
      } else if (char === "\r") {
        cell += "\n";
        if (next === "\n") {
          i++;
        }
      } else {
        cell += char;
      }
    } else if (char === "\"") {
      inQuotes = true;
    } else if (char === delimiter) {
      row.push(cell);
      cell = "";
    } else if (char === "\r" || char === "\n") {
      if (char === "\r" && next === "\n") {
        i++;
      }
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }

  if (cell !== "" || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  while (rows.length > 0 && rows[rows.length - 1].length === 1 && rows[rows.length - 1][0] === "") {
    rows.pop();
  }

  return rows;
}

export function prepareCsvTable(rows, hasHeaders, minColumns, maxColumns, minRows = null, maxRows = null) {
  const maxWidth = Math.max(...rows.map(row => row.length));
  const truncated = maxColumns != null && maxWidth > maxColumns;
  const width = Math.max(minColumns ?? 0, Math.min(maxWidth, maxColumns ?? maxWidth));
  if (width === 0 && (minRows ?? 0) > 0) {
    throw new RangeError("Cannot import rows without columns.");
  }
  const headerCount = hasHeaders === true
    ? 1
    : 0;
  const rowCount = rows.length - headerCount;
  const rowsTruncated = maxRows !== null && rowCount > maxRows;
  const limitedRows = maxRows === null
    ? rows
    : rows.slice(0, headerCount + maxRows);
  const padding = Math.max(0, (minRows ?? 0) - (limitedRows.length - headerCount));
  const columnsPadded = minColumns != null && maxWidth < minColumns && limitedRows.length + padding > 0;

  const table = limitedRows.map((row, rowIndex) => {
    const isHeader = hasHeaders === true && rowIndex === 0;
    const cells = row
      .slice(0, width)
      .map(cell => fromPlainText(cell, isHeader));

    while (cells.length < width) {
      cells.push("");
    }

    return cells;
  });

  for (let i = 0; i < padding; i++) {
    table.push(Array.from({ length: width }).fill(""));
  }

  if (width === 0) {
    table.length = 0;
  }

  return {
    table,
    truncated,
    columnsPadded,
    rowsTruncated,
    rowsPadded: padding > 0,
  };
}
