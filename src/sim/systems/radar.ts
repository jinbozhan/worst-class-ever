import type { StepContext } from '../context.ts';

/** 雷达开启期间记下全场声源，隔墙也能标出。 */
export function radarSystem({ state, rules, events }: StepContext): void {
  if (state.teacher.radarSec <= 0) return;
  for (const e of events) {
    if (e.type === 'sound') {
      state.pings.push({ pos: { ...e.pos }, left: rules.teacher.radar.pingSec });
    }
  }
}
