import { has, Held } from '../../core/command.ts';
import { addScore, commandFor, type StepContext } from '../context.ts';
import type { Rules } from '../rules.ts';
import type { GameState, Student, TaskId } from '../state.ts';

export type Interaction =
  | { kind: 'escape'; progress: number; ready: boolean }
  | { kind: 'task'; task: TaskId; progress: number };

/** 学生此刻按住 E 会做什么。规则与界面提示共用，保证两者一致。 */
export function resolveInteraction(state: GameState, rules: Rules, s: Student): Interaction | null {
  const { status } = s;
  if (status.kind === 'detained') {
    return { kind: 'escape', progress: status.escape, ready: isEscapeWindowOpen(state, rules) };
  }
  if (s.role !== 'prankster') return null;
  const task = taskFor(s);
  if (!task) return null;
  const progress = s.task.id === task ? s.task.sec / rules.tasks[task].sec : 0;
  return { kind: 'task', task, progress };
}

export function isEscapeWindowOpen(state: GameState, rules: Rules): boolean {
  return state.teacher.writingSec >= rules.detention.escapeAfterWritingSec;
}

export function interactionSystem(ctx: StepContext): void {
  for (const s of ctx.state.students) {
    const { held } = commandFor(ctx, s.id, s.yaw);
    const target = resolveInteraction(ctx.state, ctx.rules, s);
    const working = target?.kind === 'task' && has(held, Held.interact);
    s.task.active = working;
    s.noting = !working && s.status.kind === 'seated' && has(held, Held.note);
    s.peeking = !working && isCrawling(s) && has(held, Held.peek);
    if (working) work(ctx, s, target.task);
  }
}

function work(ctx: StepContext, s: Student, id: TaskId): void {
  const rule = ctx.rules.tasks[id];
  if (s.task.id !== id) s.task = { id, sec: 0, active: true };
  const before = s.task.sec;
  s.task.sec += ctx.dt;
  if (Math.floor(s.task.sec / rule.soundEverySec) > Math.floor(before / rule.soundEverySec)) {
    const { loudness, radius } = rule;
    ctx.events.push({ type: 'sound', tag: id, pos: { ...s.pos }, loudness, radius });
  }
  if (s.task.sec < rule.sec) return;
  s.task = { id, sec: 0, active: false };
  addScore(ctx.state, rule.score);
  ctx.state.tasksDone[id] += 1;
  ctx.events.push({ type: 'taskDone', student: s.id, task: id, score: rule.score });
}

function taskFor(s: Student): TaskId | null {
  if (s.status.kind === 'seated') return 'snack';
  return isCrawling(s) ? 'phone' : null;
}

function isCrawling(s: Student): boolean {
  return s.status.kind === 'free' && s.status.stance === 'crawl';
}
