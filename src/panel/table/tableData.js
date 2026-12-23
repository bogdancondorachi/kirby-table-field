export function normalizeTable(value, minColumns) {
  const rows = Array.isArray(value)
    ? value.filter(row => Array.isArray(row))
    : [];

  if (rows.every(row => row.length === 0)) {
    return [];
  }

  const width = Math.max(minColumns, ...rows.map(row => row.length));

  return rows.map(row => [
    ...row.map(cell => cell ?? ""),
    ...Array.from({ length: width - row.length }).fill(""),
  ]);
}

// Keep mutations in place so the field's reactive table and rows retain their identity.
export function appendColumn(table) {
  table.forEach(row => row.push(""));
}

export function clearColumn(table, index) {
  table.forEach(row => row[index] = "");
}

export function duplicateColumn(table, index) {
  table.forEach(row => row.splice(index + 1, 0, row[index]));
}

export function insertColumn(table, index) {
  table.forEach(row => row.splice(index, 0, ""));
}

export function removeColumn(table, index) {
  table.forEach(row => row.splice(index, 1));
}

function moveItem(items, oldIndex, newIndex) {
  const [item] = items.splice(oldIndex, 1);
  items.splice(newIndex, 0, item);
}

export function moveColumn(table, oldIndex, newIndex) {
  table.forEach(row => moveItem(row, oldIndex, newIndex));
}

export function moveRow(table, oldIndex, newIndex) {
  moveItem(table, oldIndex, newIndex);
}
