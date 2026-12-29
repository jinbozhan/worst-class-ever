import { has, Held } from '../../core/command.ts';
import { addScore, commandFor, expel, type StepContext } from '../context.ts';
import type { Student } from '../state.ts';
import { isEscapeWindowOpen, resolveInteraction } from './interaction.ts';

/** 松手后进度回退的速度，相对推进速度 */
const RELEASE_RATE = 2;

export function detentionSystem(ctx: StepContext): void {
  const { state, rules, dt } = ctx;
  const r = rules.detention;
  const open = isEscapeWindowOpen(state, rules);
  const rescued = matesBeingRescued(ctx);
  const hasFreeMate = state.students.some(
    (s) => s.role === 'prankster' && (s.status.kind === 'seated' || s.status.kind === 'free'),
  );
  const advance = (progress: number, active: boolean, sec: number) =>
    Math.max(0, progress + ((active ? 1 : -RELEASE_RATE) * dt) / sec);

  for (const s of state.students) {
    const { status } = s;
    if (status.kind !== 'detained') continue;
    const { held } = commandFor(ctx, s.id, s.yaw);
    status.escape = advance(status.escape, open && has(held, Held.interact), r.escapeHoldSec);
    status.rescue = advance(status.rescue, rescued.has(s.id), r.rescueHoldSec);
    status.left -= dt * (hasFreeMate && has(held, Held.note) ? r.repentRate : 1);
    if (status.rescue >= 1) {
      s.status = { kind: 'free', stance: 'stand' };
      ctx.events.push({ type: 'rescued', student: s.id });
    } else if (status.escape >= 1) escape(ctx, s);
    else if (status.left <= 0) expel(ctx, s);
  }
}

function matesBeingRescued(ctx: StepContext): Set<string> {
  const out = new Set<string>();
  for (const s of ctx.state.students) {
    if (s.status.kind !== 'free' || !has(commandFor(ctx, s.id, s.yaw).held, Held.interact))
      continue;
    const target = resolveInteraction(ctx.state, ctx.map, ctx.rules, s);
    if (target?.kind === 'rescue') out.add(target.mate);
  }
  return out;
}

function escape(ctx: StepContext, s: Student): void {
  const { escapePenalty, escapeSound } = ctx.rules.detention;
  s.status = { kind: 'free', stance: 'stand' };
  ctx.state.escapes += 1;
  addScore(ctx.state, -escapePenalty);
  ctx.events.push(
    { type: 'sound', tag: 'escape', pos: { ...s.pos }, ...escapeSound },
    { type: 'escaped', student: s.id },
  );
}
