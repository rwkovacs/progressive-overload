export interface Positioned {
  x: number;
  y: number;
}

const OFFSET = 1024;
const STRIDE = 4096;

/**
 * Uniform-grid broad phase. Items are bucketed by their center, so a query
 * must pad its range by the largest item radius. Cell arrays are reused
 * between frames, so rebuilding every tick allocates nothing in steady state.
 */
export class SpatialHash<T extends Positioned> {
  private readonly cells = new Map<number, T[]>();
  private readonly used: T[][] = [];

  constructor(readonly cellSize: number) {
    if (!(cellSize > 0)) throw new Error('cellSize must be positive');
  }

  private static key(cx: number, cy: number): number {
    return (cx + OFFSET) * STRIDE + (cy + OFFSET);
  }

  clear(): void {
    for (const cell of this.used) cell.length = 0;
    this.used.length = 0;
  }

  insert(item: T): void {
    const key = SpatialHash.key(Math.floor(item.x / this.cellSize), Math.floor(item.y / this.cellSize));
    let cell = this.cells.get(key);
    if (!cell) {
      cell = [];
      this.cells.set(key, cell);
    }
    if (cell.length === 0) this.used.push(cell);
    cell.push(item);
  }

  /** Every item whose cell overlaps the square around (x, y). Callers do the exact distance check. */
  query(x: number, y: number, range: number, out: T[] = []): T[] {
    out.length = 0;
    const minX = Math.floor((x - range) / this.cellSize);
    const maxX = Math.floor((x + range) / this.cellSize);
    const minY = Math.floor((y - range) / this.cellSize);
    const maxY = Math.floor((y + range) / this.cellSize);
    for (let cx = minX; cx <= maxX; cx++) {
      for (let cy = minY; cy <= maxY; cy++) {
        const cell = this.cells.get(SpatialHash.key(cx, cy));
        if (cell) for (const item of cell) out.push(item);
      }
    }
    return out;
  }

  get size(): number {
    let n = 0;
    for (const cell of this.used) n += cell.length;
    return n;
  }
}
