import type { StepContext } from '../context.ts';
import type { GameState, Outcome } from '../state.ts';

export function outcomeSystem(ctx: StepContext): void {
  const outcome = decide(ctx.state, ctx.rules.match.targetScore);
  if (!outcome) return;
  ctx.state.outcome = outcome;
  ctx.events.push({ type: 'ended', outcome });
}

function decide(state: GameState, targetScore: number): Outcome | null {
  if (state.score >= targetScore) return { winner: 'prankster', reason: 'targetReached' };
  const pranksters = state.students.filter((s) => s.role === 'prankster');
  if (pranksters.every((s) => s.status.kind === 'expelled')) {
    return { winner: 'teacher', reason: 'allExpelled' };
  }
  return state.timeLeft <= 0 ? { winner: 'teacher', reason: 'timeUp' } : null;
}
