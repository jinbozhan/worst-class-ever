import { has, Held, Pressed, type Command } from '../../core/command.ts';
import { aimVelocity, angleDelta, distance2d, yawTo } from '../../core/vec.ts';
import { commandFor, interrupt, isHittable, type StepContext } from '../context.ts';
import { floorHeight } from '../map/classroom.ts';
import { TEACHER_ID, type Student } from '../state.ts';

const FACING_BOARD_COS = 0.5;

export function teacherActionsSystem(ctx: StepContext): void {
  const { teacher: t } = ctx.state;
  const cmd = commandFor(ctx, TEACHER_ID, t.yaw);
  write(ctx, cmd);
  if (ctx.state.controlled === TEACHER_ID) boardDuty(ctx);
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

/** 迫使玩家定期背对学生，给捣蛋学生机会。 */
function boardDuty({ state, rules, events, dt }: StepContext): void {
  const { teacher: t } = state;
  const { everySec, holdSec, penalty } = rules.teacher.boardDuty;
  t.boardDue -= dt;
  if (t.writingSec >= holdSec) t.boardDue = everySec;
  if (t.boardDue > 0) return;
  t.boardDue = everySec;
  t.stamina = Math.max(0, t.stamina - penalty);
  events.push({ type: 'dutyMissed' });
}

function throwChalk(ctx: StepContext, cmd: Command): void {
  const { teacher: t } = ctx.state;
  const { chalk } = ctx.rules.teacher;
  if (t.chalkCooldown > 0 || t.stamina < chalk.cost || t.escorting) return;
  t.chalkCooldown = chalk.cooldownSec;
  t.stamina -= chalk.cost;
  const pos = { ...t.pos, y: t.pos.y + ctx.rules.heights.teacherEye };
  const { speed, range } = chalk;
  ctx.state.projectiles.push({
    kind: 'chalk',
    pos,
    vel: aimVelocity(cmd, speed),
    left: range / speed,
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
    .filter((s) => isHittable(s.status) || s.status.kind === 'stunned')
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
  interrupt(s);
  s.status = { kind: 'escorted', zone: freeZone(ctx) };
  t.escorting = s.id;
}

function freeZone(ctx: StepContext): number {
  const used = new Set(ctx.state.students.map((s) => ('zone' in s.status ? s.status.zone : -1)));
  const zone = ctx.map.detentionZones.findIndex((_, i) => !used.has(i));
  if (zone < 0) throw new Error('No free detention zone');
  return zone;
}

function finishEscort(ctx: StepContext): void {
  const { teacher: t, students } = ctx.state;
  const s = students.find((o) => o.id === t.escorting);
  if (s?.status.kind !== 'escorted') return;
  const zone = ctx.map.detentionZones[s.status.zone];
  if (!zone || distance2d(zone, t.pos) > ctx.rules.detention.arriveRange) return;
  s.pos = { x: zone.x, y: floorHeight(ctx.map, zone.x, zone.z), z: zone.z };
  s.status = { kind: 'detained', zone: s.status.zone, rescue: 0 };
  t.escorting = null;
  ctx.events.push({ type: 'detained', student: s.id });
}
