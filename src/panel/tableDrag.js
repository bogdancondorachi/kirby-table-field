const columnScrollSensitivity = 30;

export function columnAutoScrollDirection(pointer, rect) {
  const inside = pointer.x >= rect.left && pointer.x <= rect.right
    && pointer.y >= rect.top && pointer.y <= rect.bottom;
  const nearLeft = pointer.x < rect.left + columnScrollSensitivity;
  const nearRight = pointer.x > rect.right - columnScrollSensitivity;

  if (inside || (!nearLeft && !nearRight)) {
    return null;
  }

  if (nearLeft && nearRight) {
    return pointer.x < (rect.left + rect.right) / 2
      ? -1
      : 1;
  }

  return nearLeft
    ? -1
    : 1;
}

export function columnScrollEdgeX(pointerX, bounds) {
  if (bounds.right <= bounds.left) {
    return null;
  }

  const padding = Math.min(0.5, (bounds.right - bounds.left) / 2);
  return Math.max(bounds.left + padding, Math.min(pointerX, bounds.right - padding));
}

export function collectDraggedCells(table, index) {
  return Array.from(table.tBodies[0].rows)
    .map(row => row.children[index])
    .filter(cell => cell?.classList.contains("k-table-cell"))
    .map((cell) => {
      cell.classList.add("k-table-column-ghost");
      return { cell, nextSibling: cell.nextSibling };
    });
}

export function restoreDraggedCells(cells) {
  cells.forEach(({ cell, nextSibling }) => {
    cell.parentNode.insertBefore(cell, nextSibling);
    cell.classList.remove("k-table-column-ghost");
  });
}

export function moveDraggedCells(cells, newIndex) {
  cells.forEach(({ cell }) => {
    const row = cell.parentNode;
    const target = row.children[newIndex];
    const currentIndex = Array.from(row.children).indexOf(cell);

    row.insertBefore(cell, currentIndex < newIndex
      ? target.nextSibling
      : target);
  });
}

export function moveDraggedColumnAtX(column, x, direction) {
  const row = column.parentNode;
  const columns = Array.from(row.querySelectorAll(".k-table-header"));
  const target = columns.find((item) => {
    const rect = item.getBoundingClientRect();
    return x >= rect.left && x < rect.right;
  });
  const currentIndex = columns.indexOf(column);
  const targetIndex = columns.indexOf(target);

  if (targetIndex === -1 || targetIndex === currentIndex
    || (targetIndex > currentIndex && direction < 0)
    || (targetIndex < currentIndex && direction > 0)) {
    return null;
  }

  row.insertBefore(column, targetIndex > currentIndex
    ? target.nextElementSibling
    : target);
  return Array.from(row.children).indexOf(column);
}

export function moveDraggedRowAtY(row, y, previousY) {
  const body = row.parentNode;
  const rows = Array.from(body.children)
    .filter(item => item.matches(".k-table-sortable-row")
      && !item.classList.contains("k-table-row-fallback"));
  const first = rows[0];
  const last = rows[rows.length - 1];
  const target = y < first.getBoundingClientRect().top
    ? first
    : y > last.getBoundingClientRect().bottom
      ? last
      : rows.find((item) => {
          const rect = item.getBoundingClientRect();
          return y >= rect.top && y < rect.bottom;
        });
  const currentIndex = rows.indexOf(row);
  const targetIndex = rows.indexOf(target);

  if (targetIndex === -1 || targetIndex === currentIndex
    || (targetIndex > currentIndex && y < previousY)
    || (targetIndex < currentIndex && y > previousY)) {
    return false;
  }

  body.insertBefore(row, targetIndex > currentIndex
    ? target.nextElementSibling
    : target);
  return true;
}
