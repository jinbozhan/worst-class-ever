import type { Pose, TeacherMotion } from '../core/observation.ts';
import type { Vec3 } from '../core/vec.ts';
import type { SimEvent } from '../sim/context.ts';
import type { GameMap } from '../sim/map/classroom.ts';
import { eyeHeight, poseOf } from '../sim/pose.ts';
import type { Rules } from '../sim/rules.ts';
import type { GameState, Outcome, Student } from '../sim/state.ts';
import { resolveInteraction, type Interaction } from '../sim/systems/interaction.ts';
import { nearestFreeSeat } from '../sim/systems/posture.ts';

export type { GameMap, Interaction, Outcome };

export interface FigureView {
  id: string;
  pos: Vec3;
  yaw: number;
  pose: Pose;
}

/** 某一步的画面内容。不含身份，也不含别人的怀疑度。 */
export interface WorldView {
  teacher: { pos: Vec3; yaw: number; motion: TeacherMotion; stunned: boolean };
  others: FigureView[];
  chalks: Vec3[];
  self: { pos: Vec3; eyeHeight: number };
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

export type CueKind = Exclude<SimEvent['type'], 'sound' | 'writingStopped'> | 'snack' | 'phone';

/** 需要让玩家听到或看到的瞬间。mine 表示发生在自己身上。 */
export interface Cue {
  kind: CueKind;
  pos: Vec3 | null;
  mine: boolean;
}

export function projectWorld(state: GameState, rules: Rules, selfId: string): WorldView {
  const { teacher: t } = state;
  const self = getStudent(state, selfId);
  return {
    teacher: { pos: { ...t.pos }, yaw: t.yaw, motion: t.motion, stunned: t.stunSec > 0 },
    others: state.students
      .filter((s) => s !== self)
      .map((s) => ({ id: s.id, pos: { ...s.pos }, yaw: s.yaw, pose: poseOf(s) })),
    chalks: state.chalks.map((c) => ({ ...c.pos })),
    self: { pos: { ...self.pos }, eyeHeight: eyeHeight(poseOf(self), rules.heights) },
  };
}

export function projectHud(state: GameState, map: GameMap, rules: Rules, selfId: string): HudView {
  const self = getStudent(state, selfId);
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
  };
}

export function projectResult(state: GameState, rules: Rules, selfId: string): ResultView | null {
  if (!state.outcome) return null;
  return {
    outcome: state.outcome,
    score: state.score,
    targetScore: rules.match.targetScore,
    snacks: state.tasksDone.snack,
    phones: state.tasksDone.phone,
    caught: getStudent(state, selfId).caught,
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
