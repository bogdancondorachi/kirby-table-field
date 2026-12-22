export function columnCapacity(width, fixedWidth = 0) {
  return Math.max(1, Math.floor((width - fixedWidth) / 180));
}
