import { fits, raycast } from '../../core/geometry.ts';
import type { Vec3 } from '../../core/vec.ts';
import { isHittable, stun, type StepContext } from '../context.ts';
import { poseOf } from '../pose.ts';
import { floorHeight } from '../map/classroom.ts';
import type { Projectile, Student } from '../state.ts';
import { closedDoors } from './doors.ts';

/** 落点略微抬离表面，避免粉笔灰陷进墙里。 */
const SURFACE_GAP = 0.05;
const SMOKE_CENTER_HEIGHT = 0.9;
const PEEL = { radius: 0.12, height: 0.05 };
const SLIDE_STEP = 0.05;
const MAX_SLIDE_STEPS = 40;

export function projectileSystem(ctx: StepContext): void {
  ctx.state.projectiles = ctx.state.projectiles.filter((p) => fly(ctx, p));
}

/** 返回是否仍在飞行。 */
function fly(ctx: StepContext, p: Projectile): boolean {
  const speed = Math.hypot(p.vel.x, p.vel.y, p.vel.z);
  const dir = { x: p.vel.x / speed, y: p.vel.y / speed, z: p.vel.z / speed };
  const solids = [...ctx.map.boxes, ...closedDoors(ctx.state, ctx.map)];
  const reach = speed * Math.min(ctx.dt, p.left);
  const floor = dir.y < 0 ? p.pos.y / -dir.y : Infinity;
  const blocked = Math.min(raycast(p.pos, dir, reach, solids), floor);
  const travel = Math.min(reach, blocked);
  const hit = p.kind === 'chalk' ? firstHit(ctx, p.pos, dir, travel) : null;
  const darted = p.kind === 'dart' ? hitTeacher(ctx, p.pos, dir, travel) : null;
  const moved = hit?.at ?? darted ?? travel;
  p.pos.x += dir.x * moved;
  p.pos.y += dir.y * moved;
  p.pos.z += dir.z * moved;
  p.left -= ctx.dt;
  if (p.kind === 'smoke' || p.kind === 'banana') p.vel.y -= ctx.rules.items.gravity * ctx.dt;
  if (darted !== null) {
    const { teacher } = ctx.state;
    teacher.stunSec = Math.max(teacher.stunSec, ctx.rules.items.dart.stunSec);
    ctx.events.push({ type: 'darted', pos: { ...p.pos } });
    return false;
  }
  if (hit) stun(ctx, hit.student, ctx.rules.student.chalkStunSec);
  if (!hit && blocked > reach && p.left > 0) return true;
  land(ctx, p, dir);
  return false;
}

function land(ctx: StepContext, p: Projectile, dir: Vec3): void {
  const { state, rules, events } = ctx;
  const pos = {
    x: p.pos.x - dir.x * SURFACE_GAP,
    y: p.pos.y - dir.y * SURFACE_GAP,
    z: p.pos.z - dir.z * SURFACE_GAP,
  };
  if (p.kind === 'smoke') {
    state.smokes.push({ pos: { ...pos, y: SMOKE_CENTER_HEIGHT }, left: rules.items.smoke.sec });
    events.push({ type: 'smoked', pos });
  } else if (p.kind === 'banana') {
    const floor = slideToFloor(ctx, pos, dir);
    state.peels.push({ pos: floor, left: rules.items.banana.sec });
    events.push({ type: 'peelLanded', pos: { ...floor } });
  } else events.push({ type: 'chalkLanded', pos });
}

/** 落在桌上就沿来路滑回地面，否则谁也踩不到。 */
function slideToFloor({ map }: StepContext, pos: Vec3, dir: Vec3): Vec3 {
  const at = { x: pos.x, y: 0, z: pos.z };
  const flat = Math.hypot(dir.x, dir.z);
  for (let i = 0; i < MAX_SLIDE_STEPS && flat > 0 && !fits(at, PEEL, map.boxes); i++) {
    at.x -= (dir.x / flat) * SLIDE_STEP;
    at.z -= (dir.z / flat) * SLIDE_STEP;
  }
  return { ...at, y: floorHeight(map, at.x, at.z) };
}

function hitTeacher(ctx: StepContext, pos: Vec3, dir: Vec3, travel: number): number | null {
  const { stand } = ctx.rules.bodies;
  const { hitRadius } = ctx.rules.teacher.chalk;
  const at = hitCylinder(pos, dir, ctx.state.teacher.pos, stand.radius + hitRadius, stand.height);
  return at !== null && at <= travel ? at : null;
}

/** 命中判定不区分身份，否则扔粉笔就能验明谁是捣蛋学生。 */
function firstHit(
  ctx: StepContext,
  pos: Vec3,
  dir: Vec3,
  travel: number,
): { student: Student; at: number } | null {
  let best: { student: Student; at: number } | null = null;
  for (const student of ctx.state.students) {
    if (!isHittable(student.status)) continue;
    const at = hitDistance(ctx, pos, dir, student);
    if (at !== null && at <= travel && (!best || at < best.at)) best = { student, at };
  }
  return best;
}

/** 沿直线进入学生圆柱体的距离。 */
function hitDistance(ctx: StepContext, pos: Vec3, dir: Vec3, s: Student): number | null {
  const { bodies, heights, teacher } = ctx.rules;
  const pose = poseOf(s);
  const body = pose.body === 'crawling' ? bodies.crawl : bodies.stand;
  const height = pose.body === 'seated' ? heights.seatedHead + 0.1 : body.height;
  return hitCylinder(pos, dir, s.pos, body.radius + teacher.chalk.hitRadius, height);
}

function hitCylinder(pos: Vec3, dir: Vec3, base: Vec3, r: number, height: number): number | null {
  const ox = pos.x - base.x;
  const oz = pos.z - base.z;
  const a = dir.x ** 2 + dir.z ** 2;
  const b = ox * dir.x + oz * dir.z;
  const disc = b * b - a * (ox * ox + oz * oz - r * r);
  if (a < 1e-9 || disc < 0) return null;
  const enter = Math.max(0, (-b - Math.sqrt(disc)) / a);
  const leave = (-b + Math.sqrt(disc)) / a;
  if (leave < 0) return null;
  const y = pos.y + dir.y * enter;
  // 从头顶上方斜着落入圆柱也算命中
  const top = base.y + height;
  const at = y > top && dir.y < 0 ? enter + (y - top) / -dir.y : enter;
  const yAt = pos.y + dir.y * at;
  return at <= leave && yAt >= base.y && yAt <= top + 1e-6 ? at : null;
}
