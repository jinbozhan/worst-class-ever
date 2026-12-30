import { has, Held, type Command } from '../../core/command.ts';
import { moveBody, type Body } from '../../core/geometry.ts';
import { forward, type Vec3 } from '../../core/vec.ts';
import { commandFor, type StepContext } from '../context.ts';
import { floorHeight } from '../map/classroom.ts';
import { TEACHER_ID } from '../state.ts';

const ESCORT_GAP = 0.6;

export function movementSystem(ctx: StepContext): void {
  moveTeacher(ctx);
  for (const s of ctx.state.students) {
    const cmd = commandFor(ctx, s.id, s.yaw);
    if (s.status.kind === 'escorted') {
      follow(ctx, s.pos);
    } else if (s.status.kind === 'free') {
      const { bodies, student } = ctx.rules;
      const crawling = s.status.stance === 'crawl';
      const speed = crawling ? student.crawlSpeed : student.standSpeed;
      s.pos = walk(ctx, s.pos, crawling ? bodies.crawl : bodies.stand, cmd, speed);
    }
    if (s.status.kind === 'stunned' || s.fidget.id) continue;
    s.yaw = cmd.yaw;
    s.pitch = cmd.pitch;
  }
}

function moveTeacher(ctx: StepContext): void {
  const { teacher: t } = ctx.state;
  const r = ctx.rules.teacher;
  if (t.stunSec > 0) {
    t.motion = 'idle';
    return;
  }
  const cmd = commandFor(ctx, TEACHER_ID, t.yaw);
  t.yaw = cmd.yaw;
  const moving = Math.hypot(cmd.moveX, cmd.moveZ) > 0.01;
  const sprinting = moving && has(cmd.held, Held.sprint) && t.stamina > 0;
  if (sprinting) t.stamina = Math.max(0, t.stamina - r.sprintCostPerSec * ctx.dt);
  const boost = t.boostSec > 0 ? r.arrestBoostMult : 1;
  const speed = (sprinting ? r.sprintSpeed : r.walkSpeed) * boost;
  if (moving) t.pos = walk(ctx, t.pos, ctx.rules.bodies.stand, cmd, speed);
  t.motion = sprinting ? 'run' : moving ? 'walk' : 'idle';
}

function walk(ctx: StepContext, pos: Vec3, body: Body, cmd: Command, speed: number): Vec3 {
  const length = Math.hypot(cmd.moveX, cmd.moveZ);
  if (length < 0.01) return pos;
  const dist = (speed * ctx.dt) / Math.max(1, length);
  const f = forward(cmd.yaw);
  const dx = (f.x * cmd.moveZ - f.z * cmd.moveX) * dist;
  const dz = (f.z * cmd.moveZ + f.x * cmd.moveX) * dist;
  const next = moveBody(pos, body, dx, dz, ctx.map.boxes);
  next.y = floorHeight(ctx.map, next.x, next.z);
  return next;
}

/** 被押送者跟在老师身后。 */
function follow(ctx: StepContext, pos: Vec3): void {
  const { teacher: t } = ctx.state;
  const f = forward(t.yaw);
  pos.x = t.pos.x - f.x * ESCORT_GAP;
  pos.z = t.pos.z - f.z * ESCORT_GAP;
  pos.y = floorHeight(ctx.map, pos.x, pos.z);
}
