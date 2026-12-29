// 碰撞与射线算法参考自 charlesnty612/worst-class-ever（MIT）的 Physics3D.ts。
import type { Vec3 } from './vec.ts';

export interface Box {
  min: Vec3;
  max: Vec3;
  kind: 'wall' | 'deskTop' | 'deskPanel' | 'deskLeg' | 'books' | 'furniture' | 'door';
}

/** 挡视线的球体，用于烟雾 */
export interface Sphere {
  center: Vec3;
  radius: number;
}

export interface Body {
  radius: number;
  height: number;
}

const EPS = 1e-6;
const MAX_SUBSTEP = 0.05;
const RESOLVE_PASSES = 3;

const nearest = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

function overlapsHeight(box: Box, y: number, height: number): boolean {
  return box.max.y > y + EPS && box.min.y < y + height - EPS;
}

export function fits(pos: Vec3, body: Body, boxes: readonly Box[]): boolean {
  return boxes.every((b) => {
    if (!overlapsHeight(b, pos.y, body.height)) return true;
    const dx = pos.x - nearest(pos.x, b.min.x, b.max.x);
    const dz = pos.z - nearest(pos.z, b.min.z, b.max.z);
    return dx * dx + dz * dz >= body.radius * body.radius - EPS;
  });
}

/** 移动圆柱体并沿障碍滑动，返回新位置。 */
export function moveBody(
  pos: Vec3,
  body: Body,
  dx: number,
  dz: number,
  boxes: readonly Box[],
): Vec3 {
  const near = boxes.filter((b) => overlapsHeight(b, pos.y, body.height));
  const p = { ...pos };
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / MAX_SUBSTEP));
  for (let i = 0; i < steps; i++) {
    p.x += dx / steps;
    p.z += dz / steps;
    for (let pass = 0; pass < RESOLVE_PASSES; pass++) {
      if (!near.reduce((moved, b) => pushOut(p, body.radius, b) || moved, false)) break;
    }
  }
  return p;
}

function pushOut(p: Vec3, radius: number, box: Box): boolean {
  const dx = p.x - nearest(p.x, box.min.x, box.max.x);
  const dz = p.z - nearest(p.z, box.min.z, box.max.z);
  const d = Math.hypot(dx, dz);
  if (d >= radius - EPS) return false;
  if (d > EPS) {
    p.x += (dx / d) * (radius - d);
    p.z += (dz / d) * (radius - d);
    return true;
  }
  // 圆心在盒内：沿最浅的一侧推出
  const exits = [
    { depth: p.x - box.min.x, apply: () => (p.x = box.min.x - radius) },
    { depth: box.max.x - p.x, apply: () => (p.x = box.max.x + radius) },
    { depth: p.z - box.min.z, apply: () => (p.z = box.min.z - radius) },
    { depth: box.max.z - p.z, apply: () => (p.z = box.max.z + radius) },
  ];
  exits.reduce((a, b) => (b.depth < a.depth ? b : a)).apply();
  return true;
}

/** 射线与盒子的命中距离；未命中返回 Infinity。dir 须为单位向量。热点函数，不分配对象。 */
function rayBox(o: Vec3, dir: Vec3, maxDist: number, { min, max }: Box): number {
  const ix = 1 / dir.x;
  const iy = 1 / dir.y;
  const iz = 1 / dir.z;
  const x1 = slab(min.x - o.x, ix);
  const x2 = slab(max.x - o.x, ix);
  const y1 = slab(min.y - o.y, iy);
  const y2 = slab(max.y - o.y, iy);
  const z1 = slab(min.z - o.z, iz);
  const z2 = slab(max.z - o.z, iz);
  const near = Math.max(0, Math.min(x1, x2), Math.min(y1, y2), Math.min(z1, z2));
  const far = Math.min(maxDist, Math.max(x1, x2), Math.max(y1, y2), Math.max(z1, z2));
  return near > far ? Infinity : near;
}

/** 射线贴着盒面平行时 0 × ∞ 为 NaN，按 0 处理。 */
function slab(offset: number, inverse: number): number {
  return offset === 0 ? 0 : offset * inverse;
}

export function raycast(o: Vec3, dir: Vec3, maxDist: number, boxes: readonly Box[]): number {
  let best = Infinity;
  for (const box of boxes) best = Math.min(best, rayBox(o, dir, maxDist, box));
  return best;
}

/** 从 eye 能否无遮挡地看到 point。blockers 只应包含挡视线的盒子。 */
export function canSee(eye: Vec3, point: Vec3, maxDist: number, blockers: readonly Box[]): boolean {
  const d = { x: point.x - eye.x, y: point.y - eye.y, z: point.z - eye.z };
  const dist = Math.hypot(d.x, d.y, d.z);
  if (dist > maxDist) return false;
  if (dist < EPS) return true;
  const dir = { x: d.x / dist, y: d.y / dist, z: d.z / dist };
  return blockers.every((b) => rayBox(eye, dir, dist, b) >= dist - 1e-4);
}

/** 线段 ab 是否穿过球体（端点在球内也算）。 */
export function crossesSphere(a: Vec3, b: Vec3, { center, radius }: Sphere): boolean {
  const ab = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
  const ac = { x: center.x - a.x, y: center.y - a.y, z: center.z - a.z };
  const len2 = ab.x ** 2 + ab.y ** 2 + ab.z ** 2;
  const along = len2 < EPS ? 0 : (ac.x * ab.x + ac.y * ab.y + ac.z * ab.z) / len2;
  const t = nearest(along, 0, 1);
  return Math.hypot(ac.x - ab.x * t, ac.y - ab.y * t, ac.z - ab.z * t) < radius;
}
