import { canSee, raycast } from '../../core/geometry.ts';
import type { Vec3 } from '../../core/vec.ts';
import { stun, type StepContext } from '../context.ts';
import { poseOf } from '../pose.ts';
import type { Projectile, Student } from '../state.ts';

/** 落点略微抬离表面，避免紧贴障碍时视线判定被自身所在表面挡住。 */
const SURFACE_GAP = 0.05;
const SMOKE_CENTER_HEIGHT = 0.9;

export function projectileSystem(ctx: StepContext): void {
  ctx.state.projectiles = ctx.state.projectiles.filter((p) => fly(ctx, p));
}

/** 返回是否仍在飞行。 */
function fly(ctx: StepContext, p: Projectile): boolean {
  const speed = Math.hypot(p.vel.x, p.vel.y, p.vel.z);
  const dir = { x: p.vel.x / speed, y: p.vel.y / speed, z: p.vel.z / speed };
  const reach = speed * Math.min(ctx.dt, p.left);
  const floor = dir.y < 0 ? p.pos.y / -dir.y : Infinity;
  const blocked = Math.min(raycast(p.pos, dir, reach, ctx.map.boxes), floor);
  const travel = Math.min(reach, blocked);
  const hit = p.kind === 'chalk' ? firstHit(ctx, p.pos, dir, travel) : null;
  const moved = hit?.at ?? travel;
  p.pos.x += dir.x * moved;
  p.pos.y += dir.y * moved;
  p.pos.z += dir.z * moved;
  p.left -= ctx.dt;
  if (p.kind !== 'chalk') p.vel.y -= ctx.rules.items.gravity * ctx.dt;
  if (hit) stun(ctx, hit.student, ctx.rules.student.chalkStunSec);
  if (!hit && blocked > reach && p.left > 0) return true;
  land(ctx, p, dir);
  return false;
}

function land({ state, map, rules, events }: StepContext, p: Projectile, dir: Vec3): void {
  const pos = {
    x: p.pos.x - dir.x * SURFACE_GAP,
    y: p.pos.y - dir.y * SURFACE_GAP,
    z: p.pos.z - dir.z * SURFACE_GAP,
  };
  switch (p.kind) {
    case 'chalk':
      events.push({ type: 'chalkLanded', pos });
      break;
    case 'plane':
      events.push({ type: 'sound', tag: 'plane', pos, ...rules.items.planeSound });
      break;
    case 'smoke':
      state.smokes.push({
        pos: { ...pos, y: SMOKE_CENTER_HEIGHT },
        left: rules.items.smoke.sec,
      });
      events.push({ type: 'smoked', pos });
      break;
    case 'flash': {
      const { teacher: t } = state;
      const walls = map.boxes.filter((b) => b.kind === 'wall');
      const eye = { ...t.pos, y: t.pos.y + rules.heights.teacherEye };
      if (canSee(pos, eye, rules.items.flash.radius, walls))
        t.blindSec = rules.items.flash.blindSec;
      events.push({ type: 'flashed', pos });
    }
  }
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
    if (student.status.kind !== 'seated' && student.status.kind !== 'free') continue;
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
  const r = body.radius + teacher.chalk.hitRadius;
  const ox = pos.x - s.pos.x;
  const oz = pos.z - s.pos.z;
  const a = dir.x ** 2 + dir.z ** 2;
  const b = ox * dir.x + oz * dir.z;
  const disc = b * b - a * (ox * ox + oz * oz - r * r);
  if (a < 1e-9 || disc < 0) return null;
  const enter = Math.max(0, (-b - Math.sqrt(disc)) / a);
  const leave = (-b + Math.sqrt(disc)) / a;
  if (leave < 0) return null;
  const y = pos.y + dir.y * enter;
  // 从头顶上方斜着落入圆柱也算命中
  const top = s.pos.y + height;
  const at = y > top && dir.y < 0 ? enter + (y - top) / -dir.y : enter;
  const yAt = pos.y + dir.y * at;
  return at <= leave && yAt >= s.pos.y && yAt <= top + 1e-6 ? at : null;
}
