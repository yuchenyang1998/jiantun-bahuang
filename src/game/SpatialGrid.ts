export interface PositionedItem {
  x: number;
  y: number;
}

export class SpatialGrid<T extends PositionedItem> {
  private readonly cellSize: number;
  private readonly invCellSize: number;
  private readonly buckets = new Map<number, T[]>();

  constructor(cellSize = 180) {
    this.cellSize = cellSize;
    this.invCellSize = 1 / cellSize;
  }

  private hash(cx: number, cy: number): number {
    // Supports coordinates well beyond +/- 100,000
    return ((cx + 16384) << 15) ^ (cy + 16384);
  }

  public clear(): void {
    this.buckets.clear();
  }

  public insert(item: T): void {
    const cx = Math.floor(item.x * this.invCellSize);
    const cy = Math.floor(item.y * this.invCellSize);
    const key = this.hash(cx, cy);
    let list = this.buckets.get(key);
    if (!list) {
      list = [];
      this.buckets.set(key, list);
    }
    list.push(item);
  }

  public queryRadius(x: number, y: number, radius: number, out: T[] = []): T[] {
    const minX = Math.floor((x - radius) * this.invCellSize);
    const maxX = Math.floor((x + radius) * this.invCellSize);
    const minY = Math.floor((y - radius) * this.invCellSize);
    const maxY = Math.floor((y + radius) * this.invCellSize);
    const r2 = radius * radius;

    for (let cx = minX; cx <= maxX; cx++) {
      for (let cy = minY; cy <= maxY; cy++) {
        const list = this.buckets.get(this.hash(cx, cy));
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const item = list[i];
          const dx = item.x - x;
          const dy = item.y - y;
          if (dx * dx + dy * dy <= r2) {
            out.push(item);
          }
        }
      }
    }
    return out;
  }

  public getCellSize(): number {
    return this.cellSize;
  }
}
