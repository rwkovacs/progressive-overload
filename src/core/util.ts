export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function dist2(ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  return dx * dx + dy * dy;
}

/**
 * Removes dead entries in place, preserving order, without allocating a new array.
 * `onRemove` lets callers hand recycled objects back to a pool.
 */
export function compact<T extends { alive: boolean }>(items: T[], onRemove?: (item: T) => void): void {
  let write = 0;
  for (let read = 0; read < items.length; read++) {
    const item = items[read]!;
    if (item.alive) items[write++] = item;
    else onRemove?.(item);
  }
  items.length = write;
}

/** 125.4 -> "02:05" */
export function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mm = Math.floor(s / 60);
  const ss = s % 60;
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}
