import { idleCommand, type Command } from '../core/command.ts';
import type { Vec3 } from '../core/vec.ts';
import type { GameMap } from './map/classroom.ts';
import type { Rules } from './rules.ts';
import type { GameState, Outcome, Student, StudentStatus, TaskId, ThrownItem } from './state.ts';

export type SoundTag = TaskId | 'escape' | 'plane' | 'cough' | 'door' | 'yelp';

export type SimEvent =
  | { type: 'sound'; tag: SoundTag; pos: Vec3; loudness: number; radius: number }
  | { type: 'taskDone'; student: string; task: TaskId; score: number }
  | { type: 'standBlocked'; student: string }
  | { type: 'chalkThrown'; pos: Vec3 }
  | { type: 'chalkLanded'; pos: Vec3 }
  | { type: 'stunned'; student: string }
  | { type: 'arrested'; student: string }
  | { type: 'misjudged'; student: string }
  | { type: 'detained'; student: string }
  | { type: 'escaped'; student: string }
  | { type: 'rescued'; student: string }
  | { type: 'itemThrown'; student: string; item: ThrownItem; pos: Vec3 }
  | { type: 'smoked'; pos: Vec3 }
  | { type: 'sprayed'; student: string; pos: Vec3 }
  | { type: 'darted'; pos: Vec3 }
  | { type: 'flashed'; pos: Vec3 }
  | { type: 'expelled'; student: string }
  | { type: 'writingStopped' }
  | { type: 'eraserLanded'; pos: Vec3 }
  | { type: 'rollCalled'; seats: number[] }
  | { type: 'dutyMissed' }
  | { type: 'radarOn' }
  | { type: 'ended'; outcome: Outcome };

export interface StepContext {
  readonly state: GameState;
  readonly map: GameMap;
  readonly rules: Rules;
  readonly commands: ReadonlyMap<string, Command>;
  readonly events: SimEvent[];
  readonly dt: number;
}

export function commandFor(ctx: StepContext, id: string, yaw: number): Command {
  return ctx.commands.get(id) ?? idleCommand(yaw);
}

/** 中断学生正在做的一切动作。离开可行动状态时必须调用。 */
export function interrupt(s: Student): void {
  s.task.active = false;
  s.noting = false;
  s.peeking = false;
  s.fidget.id = null;
}

/** 能被粉笔、黑板擦打中的状态。 */
export function isHittable(
  status: StudentStatus,
): status is Extract<StudentStatus, { kind: 'seated' | 'free' | 'called' }> {
  return status.kind === 'seated' || status.kind === 'free' || status.kind === 'called';
}

export function stun(ctx: StepContext, s: Student, sec: number): void {
  if (!isHittable(s.status)) return;
  const resume = s.status.kind === 'called' ? s.status.resume : s.status;
  s.status = { kind: 'stunned', left: sec, resume };
  interrupt(s);
  ctx.events.push({ type: 'stunned', student: s.id });
}

export function expel(ctx: StepContext, s: Student): void {
  s.status = { kind: 'expelled' };
  interrupt(s);
  ctx.events.push({ type: 'expelled', student: s.id });
}

export function addScore(state: GameState, delta: number): void {
  state.score = Math.max(0, state.score + delta);
}
