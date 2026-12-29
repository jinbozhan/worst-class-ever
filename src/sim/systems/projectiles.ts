import { raycast } from '../../core/geometry.ts';
import { stun, type StepContext } from '../context.ts';
import { poseOf } from '../pose.ts';
import type { Chalk, Student } from '../state.ts';

export function projectileSystem(ctx: StepContext): void {
  ctx.state.chalks = ctx.state.chalks.filter((c) => fly(ctx, c));
}

/** 返回是否仍在飞行。 */
function fly(ctx: StepContext, c: Chalk): boolean {
  const { speed } = ctx.rules.teacher.chalk;
  const reach = Math.min(speed * ctx.dt, c.left);
  const floor = c.dir.y < 0 ? c.pos.y / -c.dir.y : Infinity;
  const blocked = Math.min(raycast(c.pos, c.dir, reach, ctx.map.boxes), floor);
  const travel = Math.min(reach, blocked);
  const hit = firstHit(ctx, c, travel);
  const moved = hit?.at ?? travel;
  c.pos.x += c.dir.x * moved;
  c.pos.y += c.dir.y * moved;
  c.pos.z += c.dir.z * moved;
  c.left -= moved;
  if (hit) stun(ctx, hit.student, ctx.rules.student.chalkStunSec);
  if (!hit && blocked > reach && c.left > 0) return true;
  ctx.events.push({ type: 'chalkLanded', pos: { ...c.pos } });
  return false;
}

/** 命中判定不区分身份，否则扔粉笔就能验明谁是捣蛋学生。 */
function firstHit(
  ctx: StepContext,
  c: Chalk,
  travel: number,
): { student: Student; at: number } | null {
  let best: { student: Student; at: number } | null = null;
  for (const student of ctx.state.students) {
    if (student.status.kind !== 'seated' && student.status.kind !== 'free') continue;
    const at = hitDistance(ctx, c, student);
    if (at !== null && at <= travel && (!best || at < best.at)) best = { student, at };
  }
  return best;
}

/** 粉笔沿直线进入学生圆柱体的距离。 */
function hitDistance(ctx: StepContext, c: Chalk, s: Student): number | null {
  const { bodies, heights, teacher } = ctx.rules;
  const crawling = poseOf(s).body === 'crawling';
  const body = crawling ? bodies.crawl : bodies.stand;
  const height = poseOf(s).body === 'seated' ? heights.seatedHead + 0.1 : body.height;
  const r = body.radius + teacher.chalk.hitRadius;
  const ox = c.pos.x - s.pos.x;
  const oz = c.pos.z - s.pos.z;
  const a = c.dir.x ** 2 + c.dir.z ** 2;
  const b = ox * c.dir.x + oz * c.dir.z;
  const disc = b * b - a * (ox * ox + oz * oz - r * r);
  if (a < 1e-9 || disc < 0) return null;
  const enter = Math.max(0, (-b - Math.sqrt(disc)) / a);
  const leave = (-b + Math.sqrt(disc)) / a;
  if (leave < 0) return null;
  const y = c.pos.y + c.dir.y * enter;
  // 从头顶上方斜着落入圆柱也算命中
  const top = s.pos.y + height;
  const at = y > top && c.dir.y < 0 ? enter + (y - top) / -c.dir.y : enter;
  const yAt = c.pos.y + c.dir.y * at;
  return at <= leave && yAt >= s.pos.y && yAt <= top + 1e-6 ? at : null;
}
