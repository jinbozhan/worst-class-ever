import { has, Held } from '../../core/command.ts';
import type { ItemId, SnackId } from '../../core/observation.ts';
import { distance2d } from '../../core/vec.ts';
import { commandFor, type StepContext } from '../context.ts';
import type { GameMap } from '../map/classroom.ts';
import type { Rules } from '../rules.ts';
import type { GameState, Student, TaskId } from '../state.ts';
import { aimedSlot, SNACKS } from './desk.ts';
import { blowGum, finishGum, isBlowing } from './gum.ts';
import { offerFor, takeItem } from './items.ts';

export type Interaction =
  | { kind: 'rescue'; mate: string; progress: number }
  | { kind: 'item'; item: ItemId; progress: number }
  | { kind: 'task'; task: TaskId; progress: number };

/** 学生此刻按住 E 会做什么。规则与界面提示共用，保证两者一致。 */
export function resolveInteraction(
  state: GameState,
  map: GameMap,
  rules: Rules,
  s: Student,
): Interaction | null {
  const { status } = s;
  if (s.role !== 'prankster') return null;
  const mate = status.kind === 'free' ? mateToRescue(state, rules, s) : undefined;
  if (mate?.status.kind === 'detained') {
    return { kind: 'rescue', mate: mate.id, progress: mate.status.rescue };
  }
  const offer = offerFor(state, s);
  const slot = isBlowing(s) ? 'item' : aimedSlot(rules, s, offer !== null);
  if (offer && offer !== 'gum' && slot === 'item') {
    return { kind: 'item', item: offer, progress: 0 };
  }
  const task = slot === 'item' ? 'gum' : (slot ?? taskFor(state, map, rules, s));
  if (!task) return null;
  const progress = s.task.id === task ? s.task.sec / rules.tasks[task].sec : 0;
  return { kind: 'task', task, progress };
}

export function interactionSystem(ctx: StepContext): void {
  for (const s of ctx.state.students) {
    const { held } = commandFor(ctx, s.id, s.yaw);
    const target = resolveInteraction(ctx.state, ctx.map, ctx.rules, s);
    if (target?.kind === 'item' && has(held, Held.interact)) takeItem(ctx, s, target.item);
    const task =
      has(held, Held.passNote) && canPassNote(ctx.state, ctx.rules, s)
        ? 'note'
        : target?.kind === 'task' && has(held, Held.interact)
          ? target.task
          : null;
    if (s.task.id === 'gum' && s.task.sec > 0 && task !== 'gum') finishGum(ctx, s);
    const working = task !== null;
    s.task.active = working;
    const noting = !working && s.status.kind === 'seated' && has(held, Held.note);
    // 要用桌面就得关上抽屉：装乖时一个键就能掩饰过去
    if (noting || task === 'note') s.drawerOpen = false;
    s.noting = noting;
    s.peeking = !working && isCrawling(s) && has(held, Held.peek);
    if (task === 'gum') blowGum(ctx, s);
    else if (task) work(ctx, s, task);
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
  ctx.state.score += rule.score;
  s.points += rule.score;
  ctx.state.tasksDone[id] += 1;
  if (id === 'note') ctx.state.noteCooldown = ctx.rules.note.cooldownSec;
  if (isSnack(id)) s.eaten.push(id);
  ctx.events.push({ type: 'taskDone', student: s.id, task: id, score: rule.score });
}

function isSnack(id: TaskId): id is SnackId {
  return SNACKS.some((snack) => snack === id);
}

function mateToRescue(state: GameState, rules: Rules, s: Student): Student | undefined {
  return state.students.find(
    (o) => o.status.kind === 'detained' && distance2d(o.pos, s.pos) <= rules.detention.rescueRange,
  );
}

const SPOT_TASKS = [
  { spot: 'graffiti', task: 'graffiti' },
  { spot: 'confiscated', task: 'confiscated' },
] as const;

export function isTaskLeft(state: GameState, rules: Rules, id: TaskId): boolean {
  return state.tasksDone[id] < (rules.taskLimit[id] ?? Infinity);
}

export function canPassNote(state: GameState, rules: Rules, s: Student): boolean {
  return (
    s.role === 'prankster' &&
    s.status.kind === 'seated' &&
    state.noteCooldown <= 0 &&
    isTaskLeft(state, rules, 'note') &&
    state.students.some(
      (o) =>
        o !== s &&
        o.role === 'prankster' &&
        o.status.kind === 'seated' &&
        distance2d(o.pos, s.pos) >= rules.note.mateDistance,
    )
  );
}

function taskFor(state: GameState, map: GameMap, rules: Rules, s: Student): TaskId | null {
  if (s.status.kind !== 'free') return null;
  const near = SPOT_TASKS.find(
    ({ spot, task }) =>
      isTaskLeft(state, rules, task) && distance2d(map.spots[spot], s.pos) <= rules.spotRange[spot],
  );
  return near?.task ?? (isCrawling(s) ? 'phone' : null);
}

function isCrawling(s: Student): boolean {
  return s.status.kind === 'free' && s.status.stance === 'crawl';
}
