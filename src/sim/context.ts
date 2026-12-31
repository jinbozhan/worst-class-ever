import { idleCommand, type Command } from '../core/command.ts';
import type { ItemId, OfferId } from '../core/observation.ts';
import type { Vec3 } from '../core/vec.ts';
import type { GameMap } from './map/classroom.ts';
import type { Rules } from './rules.ts';
import type { GameState, Outcome, Student, StudentStatus, TaskId } from './state.ts';

export type SoundTag = TaskId | 'door' | 'gumPop';

export type SimEvent =
  | { type: 'sound'; tag: SoundTag; pos: Vec3; loudness: number; radius: number }
  | { type: 'taskDone'; student: string; task: TaskId; score: number }
  | { type: 'standBlocked'; student: string }
  | { type: 'chalkThrown'; pos: Vec3 }
  | { type: 'chalkLanded'; pos: Vec3 }
  | { type: 'offerFound'; student: string; offer: OfferId }
  | { type: 'itemTaken'; student: string; item: ItemId }
  | { type: 'itemUsed'; student: string; item: ItemId; pos: Vec3 }
  | { type: 'smoked'; pos: Vec3 }
  | { type: 'peelLanded'; pos: Vec3 }
  | { type: 'darted'; pos: Vec3 }
  | { type: 'slipped'; pos: Vec3 }
  | { type: 'stunned'; student: string }
  | { type: 'arrested'; student: string }
  | { type: 'misjudged'; student: string }
  | { type: 'detained'; student: string }
  | { type: 'rescued'; student: string }
  | { type: 'writingStopped' }
  | { type: 'dutyMissed' }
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
  s.drawerOpen = false;
  if (s.fidget.id) s.yaw = 0;
  s.fidget.id = null;
}

/** 能被粉笔打中的状态。 */
export function isHittable(
  status: StudentStatus,
): status is Extract<StudentStatus, { kind: 'seated' | 'free' }> {
  return status.kind === 'seated' || status.kind === 'free';
}

export function stun(ctx: StepContext, s: Student, sec: number): void {
  if (!isHittable(s.status)) return;
  s.status = { kind: 'stunned', left: sec, resume: s.status };
  interrupt(s);
  ctx.events.push({ type: 'stunned', student: s.id });
}
