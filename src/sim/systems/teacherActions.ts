import { has, Held, Pressed, type Command } from '../../core/command.ts';
import { next } from '../../core/rng.ts';
import { aimVelocity, angleDelta, distance2d, yawTo } from '../../core/vec.ts';
import { commandFor, expel, interrupt, isHittable, type StepContext } from '../context.ts';
import { floorHeight } from '../map/classroom.ts';
import { isResumable, TEACHER_ID, type Student } from '../state.ts';

const FACING_BOARD_COS = 0.5;

export function teacherActionsSystem(ctx: StepContext): void {
  const { teacher: t } = ctx.state;
  const cmd = commandFor(ctx, TEACHER_ID, t.yaw);
  write(ctx, cmd);
  if (ctx.state.controlled === TEACHER_ID) boardDuty(ctx);
  if (t.stunSec > 0) return;
  if (has(cmd.pressed, Pressed.throwChalk)) throwChalk(ctx, cmd);
  if (has(cmd.pressed, Pressed.throwEraser)) throwEraser(ctx, cmd);
  if (has(cmd.pressed, Pressed.rollCall)) rollCall(ctx);
  if (has(cmd.pressed, Pressed.radar)) startRadar(ctx);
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
  launch(ctx, cmd, 'chalk', chalk);
}

function throwEraser(ctx: StepContext, cmd: Command): void {
  const { teacher: t } = ctx.state;
  const { eraser } = ctx.rules.teacher;
  if (t.eraserCooldown > 0 || t.stamina < eraser.cost || t.escorting) return;
  t.eraserCooldown = eraser.cooldownSec;
  t.stamina -= eraser.cost;
  launch(ctx, cmd, 'eraser', eraser);
}

function launch(
  { state, rules, events }: StepContext,
  cmd: Command,
  kind: 'chalk' | 'eraser',
  { speed, range }: { speed: number; range: number },
): void {
  const { pos: feet } = state.teacher;
  const pos = { ...feet, y: feet.y + rules.heights.teacherEye };
  state.projectiles.push({ kind, pos, vel: aimVelocity(cmd, speed), left: range / speed });
  events.push({ type: 'chalkThrown', pos: { ...pos } });
}

/** 随机点名，不看身份。坐着的起立；作案的呛咳，不在座位上的应声暴露。 */
function rollCall(ctx: StepContext): void {
  const { state, rules, events } = ctx;
  const { cooldownSec, count, standSec, coughSound } = rules.teacher.rollCall;
  if (state.teacher.rollCallCooldown > 0) return;
  state.teacher.rollCallCooldown = cooldownSec;
  const pool = state.students.filter((s) => isResumable(s.status));
  const called: Student[] = [];
  while (called.length < count && pool.length > 0) {
    called.push(...pool.splice(Math.floor(next(state.rollCallRng) * pool.length), 1));
  }
  for (const s of called) {
    if (!isResumable(s.status)) continue;
    if (s.task.active || s.status.kind === 'free') {
      events.push({ type: 'sound', tag: 'cough', pos: { ...s.pos }, ...coughSound });
    }
    if (s.status.kind === 'seated') {
      s.status = { kind: 'called', left: standSec, resume: s.status };
      interrupt(s);
    }
  }
  events.push({ type: 'rollCalled', seats: called.map((s) => s.seat) });
}

function startRadar({ state, rules, events }: StepContext): void {
  const { teacher: t } = state;
  if (t.radarCooldown > 0) return;
  t.radarCooldown = rules.teacher.radar.cooldownSec;
  t.radarSec = rules.teacher.radar.activeSec;
  events.push({ type: 'radarOn' });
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
