import { next, range } from '../../core/rng.ts';
import type { StepContext } from '../context.ts';
import type { FidgetId } from '../state.ts';

const FIDGETS: readonly FidgetId[] = ['drink', 'raiseHand', 'bend', 'whisper'];

/** 普通同学不时做些像作案的动作，让老师不能见动就抓。 */
export function fidgetSystem({ state, rules, dt }: StepContext): void {
  for (const s of state.students) {
    if (s.role !== 'classmate' || s.status.kind !== 'seated') continue;
    s.fidget.left -= dt;
    if (s.fidget.left > 0) continue;
    if (s.fidget.id) {
      s.fidget = { id: null, left: range(state.classRng, ...rules.fidget.everySec) };
    } else {
      const id = FIDGETS[Math.floor(next(state.classRng) * FIDGETS.length)] ?? 'drink';
      s.fidget = { id, left: rules.fidget.sec[id] };
    }
  }
}
