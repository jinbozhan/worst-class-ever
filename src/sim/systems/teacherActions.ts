import { has, Held, Pressed, type Command } from '../../core/command.ts';
import { aimVelocity, angleDelta, distance2d, yawTo } from '../../core/vec.ts';
import { commandFor, expel, interrupt, type StepContext } from '../context.ts';
import { floorHeight } from '../map/classroom.ts';
import { TEACHER_ID, type Student } from '../state.ts';

const FACING_BOARD_COS = 0.5;

export function teacherActionsSystem(ctx: StepContext): void {
  const { teacher: t } = ctx.state;
  const cmd = commandFor(ctx, TEACHER_ID, t.yaw);
  write(ctx, cmd);
  if (t.stunSec > 0) return;
  if (has(cmd.pressed, Pressed.throwChalk)) throwChalk(ctx, cmd);
  if (has(cmd.pressed, Pressed.arrest)) arrest(ctx);
  finishEscort(ctx);
}

function write(ctx: StepContext, cmd: Command): void {
  const { teacher: t } = ctx.state;
  const onPodium = floorHeight(ctx.map, t.pos.x, t.pos.z) > 0;
  const facingBoard = Math.cos(t.yaw) >= FACING_BOARD_COS;
  const writing =
    has(cmd.held, Held.write) && onPodium && facingBoard && t.motion === 'idle' && t.stunSec <= 0;
  if (!writing) {
    if (t.writingSec > 0) ctx.events.push({ type: 'writingStopped' });
    t.writingSec = 0;
    return;
  }
  const r = ctx.rules.teacher;
  t.motion = 'write';
  t.writingSec += ctx.dt;
  t.stamina = Math.min(r.maxStamina, t.stamina + r.writeRegenPerSec * ctx.dt);
}

function throwChalk(ctx: StepContext, cmd: Command): void {
  const { teacher: t } = ctx.state;
  const { chalk } = ctx.rules.teacher;
  if (t.chalkCooldown > 0 || t.stamina < chalk.cost || t.escorting) return;
  t.chalkCooldown = chalk.cooldownSec;
  t.stamina -= chalk.cost;
  const pos = { x: t.pos.x, y: t.pos.y + ctx.rules.heights.teacherEye, z: t.pos.z };
  ctx.state.projectiles.push({
    kind: 'chalk',
    pos,
    vel: aimVelocity(cmd, chalk.speed),
    left: chalk.range / chalk.speed,
  });
  ctx.events.push({ type: 'chalkThrown', pos: { ...pos } });
}

/** 优先逮捕被击晕的人，其次是最正对着的人；对普通同学或没被击晕的人动手都算误抓。 */
function arrest(ctx: StepContext): void {
  const { teacher: t, students } = ctx.state;
  const r = ctx.rules.teacher;
  if (t.escorting) return;
  const isStunned = (s: Student) => Number(s.status.kind === 'stunned');
  const offAxis = (s: Student) => Math.abs(angleDelta(t.yaw, yawTo(t.pos, s.pos)));
  const [target] = students
    .filter((s) => ['seated', 'free', 'stunned'].includes(s.status.kind))
    .filter((s) => distance2d(s.pos, t.pos) <= r.arrestRange)
    .sort((a, b) => isStunned(b) - isStunned(a) || offAxis(a) - offAxis(b));
  if (!target) return;
  if (target.role !== 'prankster' || target.status.kind !== 'stunned') {
    t.stamina = Math.max(0, t.stamina - r.misjudgeCost);
    t.stunSec = r.misjudgeStunSec;
    ctx.events.push({ type: 'misjudged', student: target.id });
    return;
  }
  capture(ctx, target);
}

function capture(ctx: StepContext, s: Student): void {
  const { teacher: t } = ctx.state;
  const r = ctx.rules.teacher;
  s.caught += 1;
  s.suspicion = 0;
  t.stamina = Math.min(r.maxStamina, t.stamina + r.arrestReward);
  t.boostSec = r.arrestBoostSec;
  ctx.events.push({ type: 'arrested', student: s.id });
  const zone = freeZone(ctx);
  if (s.caught >= ctx.rules.detention.maxCaught || zone < 0) {
    expel(ctx, s);
    return;
  }
  interrupt(s);
  s.status = { kind: 'escorted', zone };
  t.escorting = s.id;
}

function freeZone(ctx: StepContext): number {
  const used = new Set(ctx.state.students.map((s) => ('zone' in s.status ? s.status.zone : -1)));
  return ctx.map.detentionZones.findIndex((_, i) => !used.has(i));
}

function finishEscort(ctx: StepContext): void {
  const { teacher: t, students } = ctx.state;
  const s = students.find((o) => o.id === t.escorting);
  if (s?.status.kind !== 'escorted') return;
  const zone = ctx.map.detentionZones[s.status.zone];
  if (!zone || distance2d(zone, t.pos) > ctx.rules.detention.arriveRange) return;
  s.pos = { x: zone.x, y: floorHeight(ctx.map, zone.x, zone.z), z: zone.z };
  s.status = {
    kind: 'detained',
    zone: s.status.zone,
    left: ctx.rules.detention.sec,
    escape: 0,
    rescue: 0,
  };
  t.escorting = null;
  ctx.events.push({ type: 'detained', student: s.id });
}
