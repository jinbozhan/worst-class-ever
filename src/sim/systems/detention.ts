import { has, Held } from '../../core/command.ts';
import { addScore, commandFor, expel, type StepContext } from '../context.ts';
import type { Student } from '../state.ts';
import { isEscapeWindowOpen } from './interaction.ts';

const ESCAPE_DECAY = 2;

export function detentionSystem(ctx: StepContext): void {
  const r = ctx.rules.detention;
  const open = isEscapeWindowOpen(ctx.state, ctx.rules);
  for (const s of ctx.state.students) {
    const { status } = s;
    if (status.kind !== 'detained') continue;
    const pulling = open && has(commandFor(ctx, s.id, s.yaw).held, Held.interact);
    const rate = pulling ? 1 : -ESCAPE_DECAY;
    status.escape = Math.max(0, status.escape + (rate * ctx.dt) / r.escapeHoldSec);
    status.left -= ctx.dt;
    if (status.escape >= 1) escape(ctx, s);
    else if (status.left <= 0) expel(ctx, s);
  }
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
