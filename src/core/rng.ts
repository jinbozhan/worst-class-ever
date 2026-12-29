/** 随机流状态。纯数据，可随对局状态一起序列化。 */
export interface RngState {
  s: number;
}

export function createRng(seed: number): RngState {
  return { s: seed >>> 0 };
}

/** 从主种子派生互不干扰的随机流：同一名称总是得到同一条流。 */
export function deriveRng(seed: number, stream: string): RngState {
  // FNV-1a
  let h = 0x811c9dc5;
  for (let i = 0; i < stream.length; i++) {
    h = Math.imul(h ^ stream.charCodeAt(i), 0x01000193);
  }
  return createRng(Math.imul(seed ^ h, 0x9e3779b1) ^ (h >>> 15));
}

/** [0, 1)，mulberry32 算法。会推进状态。 */
export function next(rng: RngState): number {
  rng.s = (rng.s + 0x6d2b79f5) >>> 0;
  let t = rng.s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** [min, max) */
export function range(rng: RngState, min: number, max: number): number {
  return min + (max - min) * next(rng);
}

export function chance(rng: RngState, probability: number): boolean {
  return next(rng) < probability;
}
