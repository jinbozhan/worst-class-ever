export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** 朝向约定：yaw = 0 面向 -z（黑板），逆时针为正。 */
export function forward(yaw: number): { x: number; z: number } {
  return { x: -Math.sin(yaw), z: -Math.cos(yaw) };
}

export function aimVelocity(aim: { yaw: number; pitch: number }, speed: number): Vec3 {
  const f = forward(aim.yaw);
  const flat = Math.cos(aim.pitch) * speed;
  return { x: f.x * flat, y: Math.sin(aim.pitch) * speed, z: f.z * flat };
}

export function yawTo(from: Vec3, to: Vec3): number {
  return Math.atan2(from.x - to.x, from.z - to.z);
}

export function pitchTo(from: Vec3, to: Vec3): number {
  return Math.atan2(to.y - from.y, distance2d(from, to));
}

export function distance2d(a: { x: number; z: number }, b: { x: number; z: number }): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

export function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

/** 从 from 转到 to 的最短角，范围 [-π, π]。 */
export function angleDelta(from: number, to: number): number {
  const d = to - from;
  return Math.atan2(Math.sin(d), Math.cos(d));
}
