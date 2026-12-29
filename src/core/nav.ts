// 双高度层网格寻路，思路参考自 charlesnty612/worst-class-ever（MIT）的 DualLayerGridNav.ts。
import { fits, type Body, type Box } from './geometry.ts';
import { MinHeap } from './heap.ts';
import type { Vec3 } from './vec.ts';

export type NavLayer = 'stand' | 'crawl';

export interface NavBounds {
  minX: number;
  minZ: number;
  maxX: number;
  maxZ: number;
}

interface Cell {
  i: number;
  j: number;
}

const NEIGHBOURS = [-1, 0, 1].flatMap((di) =>
  [-1, 0, 1].filter((dj) => di !== 0 || dj !== 0).map((dj) => ({ i: di, j: dj })),
);
const MAX_SNAP_RING = 12;

export class NavGrid {
  private readonly cols: number;
  private readonly rows: number;
  private readonly walkable: Record<NavLayer, Uint8Array>;

  private readonly bounds: NavBounds;
  private readonly cell: number;

  constructor(
    bounds: NavBounds,
    cell: number,
    boxes: readonly Box[],
    bodies: Record<NavLayer, Body>,
  ) {
    this.bounds = bounds;
    this.cell = cell;
    this.cols = Math.round((bounds.maxX - bounds.minX) / cell);
    this.rows = Math.round((bounds.maxZ - bounds.minZ) / cell);
    const scan = (body: Body) =>
      Uint8Array.from({ length: this.cols * this.rows }, (_, n) =>
        fits(this.center({ i: n % this.cols, j: Math.floor(n / this.cols) }), body, boxes) ? 1 : 0,
      );
    this.walkable = { stand: scan(bodies.stand), crawl: scan(bodies.crawl) };
  }

  isWalkable(pos: { x: number; z: number }, layer: NavLayer): boolean {
    return this.open(this.toCell(pos), layer);
  }

  /** 路径点，含终点附近最近的可走格；不可达返回 null。 */
  findPath(from: Vec3, to: Vec3, layer: NavLayer): Vec3[] | null {
    const start = this.snap(from, layer);
    const goal = this.snap(to, layer);
    if (!start || !goal) return null;
    const cells = this.search(start, goal, layer);
    return cells && this.straighten(cells, layer).map((c) => this.center(c));
  }

  private center(c: Cell): Vec3 {
    return {
      x: this.bounds.minX + (c.i + 0.5) * this.cell,
      y: 0,
      z: this.bounds.minZ + (c.j + 0.5) * this.cell,
    };
  }

  private toCell(p: { x: number; z: number }): Cell {
    return {
      i: Math.floor((p.x - this.bounds.minX) / this.cell),
      j: Math.floor((p.z - this.bounds.minZ) / this.cell),
    };
  }

  private open(c: Cell, layer: NavLayer): boolean {
    if (c.i < 0 || c.j < 0 || c.i >= this.cols || c.j >= this.rows) return false;
    return this.walkable[layer][c.j * this.cols + c.i] === 1;
  }

  private snap(p: Vec3, layer: NavLayer): Cell | null {
    const origin = this.toCell(p);
    for (let ring = 0; ring <= MAX_SNAP_RING; ring++) {
      let best: Cell | null = null;
      let bestDist = Infinity;
      for (let di = -ring; di <= ring; di++) {
        for (let dj = -ring; dj <= ring; dj++) {
          if (Math.max(Math.abs(di), Math.abs(dj)) !== ring) continue;
          const c = { i: origin.i + di, j: origin.j + dj };
          if (!this.open(c, layer)) continue;
          const at = this.center(c);
          const d = Math.hypot(at.x - p.x, at.z - p.z);
          if (d < bestDist) {
            best = c;
            bestDist = d;
          }
        }
      }
      if (best) return best;
    }
    return null;
  }

  /** A*。禁止斜穿墙角。 */
  private search(start: Cell, goal: Cell, layer: NavLayer): Cell[] | null {
    const id = (c: Cell) => c.j * this.cols + c.i;
    const cost = new Map<number, number>([[id(start), 0]]);
    const parent = new Map<number, Cell>();
    const closed = new Set<number>();
    const heap = new MinHeap<Cell>();
    heap.push(start, octile(start, goal));

    for (let cur = heap.pop(); cur; cur = heap.pop()) {
      const curId = id(cur);
      if (closed.has(curId)) continue;
      closed.add(curId);
      if (curId === id(goal)) return trace(cur, (c) => parent.get(id(c)));
      for (const n of NEIGHBOURS) {
        const nextCell = { i: cur.i + n.i, j: cur.j + n.j };
        if (!this.open(nextCell, layer)) continue;
        const cutsCorner =
          !this.open({ i: nextCell.i, j: cur.j }, layer) ||
          !this.open({ i: cur.i, j: nextCell.j }, layer);
        if (cutsCorner) continue;
        const g = (cost.get(curId) ?? Infinity) + Math.hypot(n.i, n.j);
        if (g >= (cost.get(id(nextCell)) ?? Infinity)) continue;
        cost.set(id(nextCell), g);
        parent.set(id(nextCell), cur);
        heap.push(nextCell, g + octile(nextCell, goal));
      }
    }
    return null;
  }

  private straighten(cells: Cell[], layer: NavLayer): Cell[] {
    const out: Cell[] = [];
    let anchor: Cell | undefined;
    let prev: Cell | undefined;
    for (const c of cells) {
      if (!anchor) {
        anchor = c;
        out.push(c);
      } else if (prev && !this.clearLine(anchor, c, layer)) {
        anchor = prev;
        out.push(prev);
      }
      prev = c;
    }
    if (prev && prev !== anchor) out.push(prev);
    return out;
  }

  private clearLine(a: Cell, b: Cell, layer: NavLayer): boolean {
    const steps = Math.ceil(Math.hypot(b.i - a.i, b.j - a.j) * 4);
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      const c = { i: Math.round(a.i + (b.i - a.i) * t), j: Math.round(a.j + (b.j - a.j) * t) };
      if (!this.open(c, layer)) return false;
    }
    return true;
  }
}

function octile(a: Cell, b: Cell): number {
  const dx = Math.abs(a.i - b.i);
  const dz = Math.abs(a.j - b.j);
  return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz);
}

function trace(end: Cell, parentOf: (c: Cell) => Cell | undefined): Cell[] {
  const path: Cell[] = [];
  for (let c: Cell | undefined = end; c; c = parentOf(c)) path.push(c);
  return path.reverse();
}
