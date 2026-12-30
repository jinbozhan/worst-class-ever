import { has, Held } from '../../core/command.ts';
import { commandFor, type StepContext } from '../context.ts';
import { resolveInteraction } from './interaction.ts';

/** 松手后进度回退的速度，相对推进速度 */
const RELEASE_RATE = 2;

/** 罚站没有时限，只能等同学来救。 */
export function detentionSystem(ctx: StepContext): void {
  const rescued = matesBeingRescued(ctx);
  const { rescueHoldSec } = ctx.rules.detention;
  for (const s of ctx.state.students) {
    const { status } = s;
    if (status.kind !== 'detained') continue;
    const rate = rescued.has(s.id) ? 1 : -RELEASE_RATE;
    status.rescue = Math.max(0, status.rescue + (rate * ctx.dt) / rescueHoldSec);
    if (status.rescue < 1) continue;
    s.status = { kind: 'free', stance: 'stand' };
    ctx.events.push({ type: 'rescued', student: s.id });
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
