export function columnDragBounds(scroll, row) {
  const scrollRect = scroll.getBoundingClientRect();
  const index = row.querySelector(".k-table-index-column");
  const options = row.querySelector(".k-table-options-column");

  return {
    left: index
      ? Math.max(scrollRect.left, index.getBoundingClientRect().right)
      : scrollRect.left,
    right: options
      ? Math.min(scrollRect.right, options.getBoundingClientRect().left)
      : scrollRect.right,
  };
}

export function columnGhostStyle(table, scroll, header, lastCell) {
  const headerRect = header.getBoundingClientRect();
  const tableRect = table.getBoundingClientRect();
  const bounds = columnDragBounds(scroll, header.parentNode);
  const borderWidth = Number.parseFloat(getComputedStyle(header).borderLeftWidth);
  const left = Math.max(headerRect.left + borderWidth, bounds.left);
  const right = Math.min(headerRect.right, bounds.right);

  if (right <= left) {
    return null;
  }

  return {
    top: `${headerRect.top - tableRect.top}px`,
    left: `${left - tableRect.left}px`,
    width: `${right - left}px`,
    height: `${lastCell.getBoundingClientRect().bottom - headerRect.top}px`,
  };
}

export function focusOutlineStyles(table, scroll, cell) {
  const cellRect = cell.getBoundingClientRect();
  const tableRect = table.getBoundingClientRect();
  const cellStyle = getComputedStyle(cell);
  const bottom = cellRect.bottom - Number.parseFloat(cellStyle.borderBottomWidth);
  const row = scroll.querySelector("thead tr");
  const bounds = columnDragBounds(scroll, row);
  const left = Math.max(cellRect.left + Number.parseFloat(cellStyle.borderLeftWidth), bounds.left);
  const right = Math.min(cellRect.right, bounds.right);

  if (right <= left) {
    return null;
  }

  return {
    clip: {
      clipPath: `inset(-2px ${tableRect.right - bounds.right - 2}px -2px ${bounds.left - tableRect.left - 2}px)`,
    },
    outline: {
      top: `${cellRect.top - tableRect.top}px`,
      left: `${left - tableRect.left}px`,
      width: `${right - left}px`,
      height: `${bottom - cellRect.top}px`,
    },
  };
}

export function rowGhostStyle(table, scroll, row) {
  const rowRect = row.getBoundingClientRect();
  const scrollRect = scroll.getBoundingClientRect();
  const tableRect = table.getBoundingClientRect();
  const borderWidth = Number.parseFloat(getComputedStyle(row.cells[0]).borderBottomWidth);
  const left = Math.max(rowRect.left, scrollRect.left);
  const right = Math.min(rowRect.right, scrollRect.right);

  if (right <= left) {
    return null;
  }

  return {
    top: `${rowRect.top - tableRect.top}px`,
    left: `${left - tableRect.left}px`,
    width: `${right - left}px`,
    height: `${rowRect.height - borderWidth}px`,
  };
}
