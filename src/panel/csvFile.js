import { serializeCsv } from "./csv.js";

export function downloadCsv(table, fieldName) {
  const csv = serializeCsv(table);
  const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const name = (fieldName || "table").replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "") || "table";

  link.href = url;
  link.download = `${name}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function readCsvFile(event, onLoad, onError) {
  const file = event.target.files?.[0];
  event.target.value = "";

  if (!file) {
    return;
  }

  const reader = new FileReader();

  reader.onload = () => {
    onLoad(String(reader.result ?? ""));
  };
  reader.onerror = onError;
  reader.readAsText(file, "UTF-8");
}
