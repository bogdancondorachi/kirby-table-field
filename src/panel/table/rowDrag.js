import { addDragPointerListeners, removeDragPointerListeners } from "./tableDrag.js";

function moveDraggedRowAtY(row, y, previousY) {
  const body = row.parentNode;
  const rows = Array.from(body.children)
    .filter(item => item.matches(".k-table-sortable-row")
      && !item.classList.contains("k-table-row-fallback")
      && item.getClientRects().length > 0);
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

export function createRowDragController({ getRow, getScroll, onChange, onPointerMove: onPointer }) {
  let pointerY = null;

  function onPointerMove(event) {
    const row = getRow();
    if (!row) {
      return;
    }

    const pointer = event.touches ? event.touches[0] : event;
    if (!pointer) {
      return;
    }

    onPointer(pointer);
    const previousY = pointerY;
    pointerY = pointer.clientY;
    const body = row.parentNode;
    const bodyRect = body.getBoundingClientRect();
    const scrollRect = getScroll().getBoundingClientRect();

    if (previousY === null || pointer.clientY === previousY
      || (pointer.clientX >= scrollRect.left && pointer.clientX <= scrollRect.right
        && pointer.clientY >= bodyRect.top && pointer.clientY <= bodyRect.bottom)) {
      return;
    }

    if (moveDraggedRowAtY(row, pointer.clientY, previousY)) {
      onChange();
    }
  }

  return {
    start(originalEvent) {
      const pointer = originalEvent?.touches?.[0] ?? originalEvent;
      pointerY = pointer?.clientY ?? null;
      addDragPointerListeners(onPointerMove);
    },
    stop() {
      removeDragPointerListeners(onPointerMove);
      pointerY = null;
    },
    onAutoScroll(_offsetX, offsetY, _event, _touchEvent, scrollElement) {
      if (scrollElement === getScroll()) {
        scrollElement.scrollTop += offsetY;
        return;
      }

      return "continue";
    },
  };
}
