import { columnAutoScrollDirection } from "./tableDrag.js";
import { columnDragBounds } from "./tableGeometry.js";

export const columnScrollSpeed = 13;

export function createColumnAutoScroller({ getScroll, getDraggedColumn, onScrollEdge }) {
  let frame = null;
  let pointer = null;
  let previousTime = null;

  function onFrame(time) {
    frame = null;
    const currentPointer = pointer;
    const scroll = getScroll();
    if (!getDraggedColumn() || !currentPointer || !scroll) {
      previousTime = null;
      return;
    }

    const direction = columnAutoScrollDirection(currentPointer, scroll.getBoundingClientRect());
    if (direction === null) {
      previousTime = null;
      return;
    }

    const elapsed = previousTime === null
      ? 16
      : Math.min(time - previousTime, 50);
    previousTime = time;
    const previousScroll = scroll.scrollLeft;
    scroll.scrollLeft += direction * columnScrollSpeed * elapsed / 24;
    if (scroll.scrollLeft === previousScroll) {
      previousTime = null;
      return;
    }

    const bounds = columnDragBounds(getScroll(), getDraggedColumn().parentNode);
    onScrollEdge(currentPointer, direction, bounds);
    frame = requestAnimationFrame(onFrame);
  }

  return {
    get pointer() {
      return pointer;
    },
    updatePointer(x, y) {
      pointer = { x, y };
      if (frame === null) {
        frame = requestAnimationFrame(onFrame);
      }
    },
    stop() {
      if (frame !== null) {
        cancelAnimationFrame(frame);
      }
      frame = null;
      pointer = null;
      previousTime = null;
    },
  };
}
