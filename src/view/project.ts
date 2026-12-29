import type { Pose, TeacherMotion } from '../core/observation.ts';
import { distance2d, type Vec3 } from '../core/vec.ts';
import type { SimEvent } from '../sim/context.ts';
import type { GameMap, Spot } from '../sim/map/classroom.ts';
import { eyeHeight, poseOf } from '../sim/pose.ts';
import type { Rules, Side } from '../sim/rules.ts';
import {
  TEACHER_ID,
  type GameState,
  type ItemId,
  type Outcome,
  type Projectile,
  type Student,
  type TaskId,
  type ThrownItem,
} from '../sim/state.ts';
import {
  canPassNote,
  isMusicPlaying,
  isTaskLeft,
  resolveInteraction,
  type Interaction,
} from '../sim/systems/interaction.ts';
import { nearestFreeSeat } from '../sim/systems/posture.ts';

export type { GameMap, Interaction, ItemId, Outcome, Side, TaskId, ThrownItem };

/** WorldView.self.id 为此值时，玩家扮演老师 */
export const TEACHER = TEACHER_ID;

export interface FigureView {
  id: string;
  pos: Vec3;
  yaw: number;
  pose: Pose;
  /** 对玩家隐身 */
  hidden: boolean;
  /** 手里拿的东西，近看能分辨 */
  prop: 'cup' | 'snack' | 'phone' | 'note' | null;
  /** 头顶标记：学生方看到队友，老师方看到抓过的人 */
  marked: boolean;
}

/** 玩家看到的画面，按所属一方过滤。 */
export interface WorldView {
  teacher: { pos: Vec3; yaw: number; motion: TeacherMotion; stunned: boolean };
  students: FigureView[];
  projectiles: { kind: Projectile['kind']; pos: Vec3 }[];
  smokes: { pos: Vec3; radius: number }[];
  self: { id: string; pos: Vec3; yaw: number; eyeHeight: number };
  music: boolean;
  /** 与 map.doors 一一对应 */
  doorsOpen: boolean[];
  /** 还在原处的物品 */
  spots: Record<Spot, boolean>;
  /** 声源雷达标出的位置，仅老师方有 */
  pings: Vec3[];
  /** 押送目的地，仅老师方有 */
  escortTo: { x: number; z: number } | null;
}

export type HudView = StudentHudView | TeacherHudView;

export interface TeacherHudView {
  side: 'teacher';
  timeLeft: number;
  score: number;
  targetScore: number;
  stamina: number;
  chalkReady: boolean;
  eraserReady: boolean;
  rollCallCooldown: number;
  radarCooldown: number;
  boardDue: number;
  /** 当前这次板书的完成度 0–1 */
  boardProgress: number;
  writing: boolean;
  canArrest: boolean;
  escorting: boolean;
  stunned: boolean;
  blind: boolean;
  arrests: number;
}

export interface StudentHudView {
  side: 'prankster';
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
  /** 隐身剩余秒数 */
  hiddenSec: number;
  canPassNote: boolean;
  /** 纸条进度 0–1 */
  noteProgress: number;
  notesLeft: number;
  items: Record<ItemId, number>;
  squad: { id: string; body: Pose['body']; suspicion: number; controlled: boolean }[];
}

export interface ResultView {
  won: boolean;
  outcome: Outcome;
  score: number;
  targetScore: number;
  snacks: number;
  phones: number;
  /** 传纸条、换粉笔、偷午饭的总次数 */
  specials: number;
  caught: number;
  escapes: number;
}

export type CueKind =
  | Exclude<SimEvent['type'], 'sound' | 'writingStopped'>
  | Exclude<Extract<SimEvent, { type: 'sound' }>['tag'], 'escape'>;

/** 需要让玩家听到或看到的瞬间。mine 表示发生在自己身上。 */
export interface Cue {
  kind: CueKind;
  pos: Vec3 | null;
  mine: boolean;
  /** 被点到的座位号 */
  seats?: number[];
}

export function projectWorld(state: GameState, map: GameMap, rules: Rules): WorldView {
  const { teacher: t } = state;
  const asTeacher = state.controlled === TEACHER_ID;
  return {
    teacher: { pos: { ...t.pos }, yaw: t.yaw, motion: t.motion, stunned: t.stunSec > 0 },
    // 隐身的人谁也看不见，队友除外
    students: state.students.map((s) => ({
      id: s.id,
      pos: { ...s.pos },
      yaw: s.yaw,
      pose: poseOf(s),
      hidden: s.hiddenSec > 0 && asTeacher,
      prop: propOf(s),
      marked: asTeacher ? s.caught > 0 : s.role === 'prankster',
    })),
    projectiles: state.projectiles.map((p) => ({ kind: p.kind, pos: { ...p.pos } })),
    smokes: state.smokes.map((s) => ({ pos: { ...s.pos }, radius: rules.items.smoke.radius })),
    self: asTeacher
      ? { id: TEACHER_ID, pos: { ...t.pos }, yaw: t.yaw, eyeHeight: rules.heights.teacherEye }
      : studentEye(getStudent(state, state.controlled), rules),
    music: isMusicPlaying(state, rules),
    doorsOpen: state.doors.map((d) => d.open),
    spots: {
      lunch: isTaskLeft(state, rules, 'lunch'),
      chalkBox: true,
      pliers: isTaskLeft(state, rules, 'pliers'),
    },
    pings: asTeacher ? state.pings.map((p) => ({ ...p.pos })) : [],
    escortTo: asTeacher ? escortZone(state, map) : null,
  };
}

function studentEye(s: Student, rules: Rules): WorldView['self'] {
  const height = eyeHeight(poseOf(s), rules.heights);
  return { id: s.id, pos: { ...s.pos }, yaw: s.yaw, eyeHeight: height };
}

const TASK_PROP: Record<TaskId, FigureView['prop']> = {
  snack: 'snack',
  lunch: 'snack',
  phone: 'phone',
  note: 'note',
  chalkSwap: null,
  pliers: null,
};

function propOf(s: Student): FigureView['prop'] {
  if (s.task.active) return TASK_PROP[s.task.id];
  return s.fidget.id === 'drink' ? 'cup' : null;
}

function escortZone(state: GameState, map: GameMap): WorldView['escortTo'] {
  const s = state.students.find((o) => o.id === state.teacher.escorting);
  const zone = s?.status.kind === 'escorted' ? map.detentionZones[s.status.zone] : null;
  return zone ?? null;
}

export function projectHud(state: GameState, map: GameMap, rules: Rules): HudView {
  if (state.controlled === TEACHER_ID) return projectTeacherHud(state, rules);
  const self = getStudent(state, state.controlled);
  return {
    side: 'prankster',
    timeLeft: state.timeLeft,
    score: state.score,
    targetScore: rules.match.targetScore,
    suspicion: self.suspicion / rules.suspicion.max,
    body: poseOf(self).body,
    interaction: resolveInteraction(state, map, rules, self),
    canSit: self.status.kind === 'free' && nearestFreeSeat({ state, map, rules }, self) !== null,
    detentionLeft: self.status.kind === 'detained' ? self.status.left : null,
    caught: self.caught,
    maxCaught: rules.detention.maxCaught,
    music: isMusicPlaying(state, rules),
    hiddenSec: self.hiddenSec,
    canPassNote: canPassNote(state, rules, self),
    noteProgress: self.task.id === 'note' ? self.task.sec / rules.tasks.note.sec : 0,
    notesLeft: (rules.taskLimit.note ?? 0) - state.tasksDone.note,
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

function projectTeacherHud(state: GameState, rules: Rules): TeacherHudView {
  const { teacher: t } = state;
  const { chalk, eraser, boardDuty, maxStamina, arrestRange } = rules.teacher;
  return {
    side: 'teacher',
    timeLeft: state.timeLeft,
    score: state.score,
    targetScore: rules.match.targetScore,
    stamina: t.stamina / maxStamina,
    chalkReady: t.chalkCooldown <= 0 && t.stamina >= chalk.cost,
    eraserReady: t.eraserCooldown <= 0 && t.stamina >= eraser.cost,
    rollCallCooldown: t.rollCallCooldown,
    radarCooldown: t.radarCooldown,
    boardDue: t.boardDue,
    boardProgress: Math.min(1, t.writingSec / boardDuty.holdSec),
    writing: t.motion === 'write',
    canArrest:
      !t.escorting &&
      state.students.some(
        (s) => s.status.kind === 'stunned' && distance2d(s.pos, t.pos) <= arrestRange,
      ),
    escorting: t.escorting !== null,
    stunned: t.stunSec > 0,
    blind: t.blindSec > 0,
    arrests: state.students.reduce((n, s) => n + s.caught, 0),
  };
}

export function projectResult(state: GameState, rules: Rules): ResultView | null {
  if (!state.outcome) return null;
  const side: Side = state.controlled === TEACHER_ID ? 'teacher' : 'prankster';
  return {
    won: state.outcome.winner === side,
    outcome: state.outcome,
    score: state.score,
    targetScore: rules.match.targetScore,
    snacks: state.tasksDone.snack,
    phones: state.tasksDone.phone,
    specials: state.tasksDone.note + state.tasksDone.chalkSwap + state.tasksDone.lunch,
    caught: state.students.reduce((n, s) => n + s.caught, 0),
    escapes: state.escapes,
  };
}

/** 告诉老师这些等于替他抓人 */
const HIDDEN_FROM_TEACHER: ReadonlySet<SimEvent['type']> = new Set(['taskDone', 'standBlocked']);

export function projectCues(events: readonly SimEvent[], selfId: string): Cue[] {
  return events.flatMap((e): Cue[] => {
    if (e.type === 'writingStopped') return [];
    if (selfId === TEACHER_ID && HIDDEN_FROM_TEACHER.has(e.type)) return [];
    if (e.type === 'sound') {
      return e.tag === 'escape' ? [] : [{ kind: e.tag, pos: e.pos, mine: false }];
    }
    return [
      {
        kind: e.type,
        pos: 'pos' in e ? e.pos : null,
        mine: 'student' in e && e.student === selfId,
        ...('seats' in e && { seats: e.seats }),
      },
    ];
  });
}

function getStudent(state: GameState, id: string): Student {
  const s = state.students.find((o) => o.id === id);
  if (!s) throw new Error(`Unknown student ${id}`);
  return s;
}
