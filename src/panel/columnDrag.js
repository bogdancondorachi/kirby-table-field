import { createColumnAutoScroller } from "./columnAutoScroll.js";
import {
  addDragPointerListeners,
  collectDraggedCells,
  columnScrollEdgeX,
  moveDraggedColumnAtX,
  removeDragPointerListeners,
} from "./tableDrag.js";
import { columnDragBounds } from "./tableGeometry.js";

export function createColumnDragController({ getColumn, getScroll, onChange, onGhostChange }) {
  let pointerX = null;
  let scrollLeft = null;
  const autoScroller = createColumnAutoScroller({
    getScroll,
    getDraggedColumn: getColumn,
    onScrollEdge: moveColumnAtScrollEdge,
  });

  function moveColumnAtX(x, direction) {
    const column = getColumn();
    const newIndex = moveDraggedColumnAtX(column, x, direction);
    if (newIndex !== null) {
      onChange({ item: column, newIndex });
    }
  }

  function moveColumnAtScrollEdge(pointer, direction, bounds) {
    const x = columnScrollEdgeX(pointer.x, bounds);
    if (x === null) {
      return;
    }

    moveColumnAtX(x, direction);
  }

  function onPointerMove(event) {
    const column = getColumn();
    if (!column) {
      return;
    }

    const pointer = event.touches ? event.touches[0] : event;
    if (!pointer) {
      return;
    }

    autoScroller.updatePointer(pointer.clientX, pointer.clientY);

    const previousX = pointerX;
    pointerX = pointer.clientX;
    const row = column.parentNode;
    const rowRect = column.getBoundingClientRect();
    const bounds = columnDragBounds(getScroll(), row);

    if (previousX === null || pointer.clientX === previousX
      || (pointer.clientY >= rowRect.top && pointer.clientY <= rowRect.bottom)
      || pointer.clientX < bounds.left || pointer.clientX > bounds.right) {
      return;
    }

    moveColumnAtX(pointer.clientX, Math.sign(pointer.clientX - previousX));
  }

  return {
    start(event, table) {
      scrollLeft = getScroll().scrollLeft;
      const pointer = event.originalEvent?.touches?.[0] ?? event.originalEvent;
      pointerX = pointer?.clientX ?? null;
      addDragPointerListeners(onPointerMove);
      return collectDraggedCells(table, event.oldIndex);
    },
    stop() {
      removeDragPointerListeners(onPointerMove);
      autoScroller.stop();
      scrollLeft = null;
      pointerX = null;
    },
    onScroll() {
      const column = getColumn();
      if (!column) {
        return;
      }

      const scroll = getScroll();
      const direction = Math.sign(scroll.scrollLeft - scrollLeft);
      scrollLeft = scroll.scrollLeft;
      const pointer = autoScroller.pointer;
      const rect = scroll.getBoundingClientRect();
      const bounds = columnDragBounds(getScroll(), column.parentNode);

      if (direction && pointer
        && pointer.x >= rect.left && pointer.x <= rect.right
        && pointer.y >= rect.top && pointer.y <= rect.bottom
        && (pointer.x <= bounds.left || pointer.x >= bounds.right)) {
        moveColumnAtScrollEdge(pointer, direction, bounds);
      }
      onGhostChange(column);
    },
  };
}
