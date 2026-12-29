import type { StepContext } from '../context.ts';
import type { Outcome } from '../state.ts';

export function outcomeSystem(ctx: StepContext): void {
  const outcome = decide(ctx);
  if (!outcome) return;
  ctx.state.outcome = outcome;
  ctx.events.push({ type: 'ended', outcome });
}

function decide({ state, rules, dt }: StepContext): Outcome | null {
  if (state.score >= rules.match.targetScore)
    return { winner: 'prankster', reason: 'targetReached' };
  const pranksters = state.students.filter((s) => s.role === 'prankster');
  if (pranksters.every((s) => s.status.kind === 'expelled')) {
    return { winner: 'teacher', reason: 'allExpelled' };
  }
  const remaining = pranksters.filter((s) => s.status.kind !== 'expelled');
  const allCaught = remaining.length > 1 && remaining.every((s) => s.status.kind === 'detained');
  state.allCaughtSec = allCaught ? state.allCaughtSec + dt : 0;
  if (state.allCaughtSec >= rules.detention.allCaughtSec) {
    return { winner: 'teacher', reason: 'allDetained' };
  }
  return state.timeLeft <= 0 ? { winner: 'teacher', reason: 'timeUp' } : null;
}
