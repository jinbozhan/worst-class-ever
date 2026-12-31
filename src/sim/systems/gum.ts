import type { StepContext } from '../context.ts';
import type { Rules } from '../rules.ts';
import type { GameState, Student } from '../state.ts';

/** 泡泡越大，分涨得越快。 */
export function gumPoints(rules: Rules, sec: number): number {
  const { score, sec: full } = rules.tasks.gum;
  return Math.floor(score * Math.min(1, sec / full) ** 2 + 1e-6);
}

/** 吹起来之后不必再对准抽屉，可以抬头盯着老师。 */
export function isBlowing(s: Student): boolean {
  return s.task.id === 'gum' && s.task.sec > 0 && s.status.kind === 'seated' && s.drawerOpen;
}

/** 边吹边得分；吹满就爆，响声会引来老师。 */
export function blowGum(ctx: StepContext, s: Student): void {
  const { state, rules, events, dt } = ctx;
  if (s.task.id !== 'gum') s.task = { id: 'gum', sec: 0, active: true };
  const { sec: full, soundEverySec, loudness, radius } = rules.tasks.gum;
  const before = s.task.sec;
  const after = Math.min(full, before + dt);
  s.task.sec = after;
  addPoints(state, s, gumPoints(rules, after) - gumPoints(rules, before));
  if (Math.floor(after / soundEverySec) > Math.floor(before / soundEverySec)) {
    events.push({ type: 'sound', tag: 'gum', pos: { ...s.pos }, loudness, radius });
  }
  if (after < full - dt / 2) return;
  finishGum(ctx, s);
  events.push({ type: 'sound', tag: 'gumPop', pos: { ...s.pos }, ...rules.gum.pop });
}

/** 松手、关抽屉或被打断都算吹完，已得的分不收回。 */
export function finishGum({ state, rules, events }: StepContext, s: Student): void {
  const score = gumPoints(rules, s.task.sec);
  const tooShort = s.task.sec < rules.gum.minSec;
  s.task = { id: 'gum', sec: 0, active: false };
  if (tooShort) return;
  state.items.offer = null;
  state.tasksDone.gum += 1;
  events.push({ type: 'taskDone', student: s.id, task: 'gum', score });
}

function addPoints(state: GameState, s: Student, points: number): void {
  state.score += points;
  s.points += points;
}
