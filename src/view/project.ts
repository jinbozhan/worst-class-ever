import type { Pose, TeacherMotion } from '../core/observation.ts';
import type { Vec3 } from '../core/vec.ts';
import type { SimEvent } from '../sim/context.ts';
import type { GameMap } from '../sim/map/classroom.ts';
import { eyeHeight, poseOf } from '../sim/pose.ts';
import type { Rules } from '../sim/rules.ts';
import type { GameState, ItemId, Outcome, Projectile, Student } from '../sim/state.ts';
import {
  isMusicPlaying,
  resolveInteraction,
  type Interaction,
} from '../sim/systems/interaction.ts';
import { nearestFreeSeat } from '../sim/systems/posture.ts';

export type { GameMap, Interaction, ItemId, Outcome };

export interface FigureView {
  id: string;
  pos: Vec3;
  yaw: number;
  pose: Pose;
  /** 捣蛋队友，头顶显示标记 */
  mate: boolean;
}

/** 捣蛋学生一方看到的画面。 */
export interface WorldView {
  teacher: { pos: Vec3; yaw: number; motion: TeacherMotion; stunned: boolean };
  students: FigureView[];
  projectiles: { kind: Projectile['kind']; pos: Vec3 }[];
  smokes: { pos: Vec3; radius: number }[];
  self: { id: string; pos: Vec3; yaw: number; eyeHeight: number };
  music: boolean;
}

export interface HudView {
  timeLeft: number;
  score: number;
  targetScore: number;
  suspicion: number;
  body: Pose['body'];
  interaction: Interaction | null;
  canSit: boolean;
  detentionLeft: number | null;
  caught: number;
  maxCaught: number;
  music: boolean;
  items: Record<ItemId, number>;
  squad: { id: string; body: Pose['body']; suspicion: number; controlled: boolean }[];
}

export interface ResultView {
  outcome: Outcome;
  score: number;
  targetScore: number;
  snacks: number;
  phones: number;
  caught: number;
  escapes: number;
}

export type CueKind =
  Exclude<SimEvent['type'], 'sound' | 'writingStopped'> | 'snack' | 'phone' | 'plane';

/** 需要让玩家听到或看到的瞬间。mine 表示发生在自己身上。 */
export interface Cue {
  kind: CueKind;
  pos: Vec3 | null;
  mine: boolean;
}

export function projectWorld(state: GameState, rules: Rules): WorldView {
  const { teacher: t } = state;
  const self = getStudent(state, state.controlled);
  return {
    teacher: { pos: { ...t.pos }, yaw: t.yaw, motion: t.motion, stunned: t.stunSec > 0 },
    students: state.students.map((s) => ({
      id: s.id,
      pos: { ...s.pos },
      yaw: s.yaw,
      pose: poseOf(s),
      mate: s.role === 'prankster',
    })),
    projectiles: state.projectiles.map((p) => ({ kind: p.kind, pos: { ...p.pos } })),
    smokes: state.smokes.map((s) => ({ pos: { ...s.pos }, radius: rules.items.smoke.radius })),
    self: {
      id: self.id,
      pos: { ...self.pos },
      yaw: self.yaw,
      eyeHeight: eyeHeight(poseOf(self), rules.heights),
    },
    music: isMusicPlaying(state, rules),
  };
}

export function projectHud(state: GameState, map: GameMap, rules: Rules): HudView {
  const self = getStudent(state, state.controlled);
  return {
    timeLeft: state.timeLeft,
    score: state.score,
    targetScore: rules.match.targetScore,
    suspicion: self.suspicion / rules.suspicion.max,
    body: poseOf(self).body,
    interaction: resolveInteraction(state, rules, self),
    canSit: self.status.kind === 'free' && nearestFreeSeat({ state, map, rules }, self) !== null,
    detentionLeft: self.status.kind === 'detained' ? self.status.left : null,
    caught: self.caught,
    maxCaught: rules.detention.maxCaught,
    music: isMusicPlaying(state, rules),
    items: { ...state.items },
    squad: state.students
      .filter((s) => s.role === 'prankster')
      .map((s) => ({
        id: s.id,
        body: poseOf(s).body,
        suspicion: s.suspicion / rules.suspicion.max,
        controlled: s === self,
      })),
  };
}

export function projectResult(state: GameState, rules: Rules): ResultView | null {
  if (!state.outcome) return null;
  return {
    outcome: state.outcome,
    score: state.score,
    targetScore: rules.match.targetScore,
    snacks: state.tasksDone.snack,
    phones: state.tasksDone.phone,
    caught: state.students.reduce((n, s) => n + s.caught, 0),
    escapes: state.escapes,
  };
}

export function projectCues(events: readonly SimEvent[], selfId: string): Cue[] {
  return events.flatMap((e): Cue[] => {
    if (e.type === 'writingStopped') return [];
    if (e.type === 'sound') {
      return e.tag === 'escape' ? [] : [{ kind: e.tag, pos: e.pos, mine: false }];
    }
    return [
      {
        kind: e.type,
        pos: 'pos' in e ? e.pos : null,
        mine: 'student' in e && e.student === selfId,
      },
    ];
  });
}

function getStudent(state: GameState, id: string): Student {
  const s = state.students.find((o) => o.id === id);
  if (!s) throw new Error(`Unknown student ${id}`);
  return s;
}
