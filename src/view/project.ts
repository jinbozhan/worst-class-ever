import type { ItemId, OfferId, Pose, SnackId, TeacherMotion } from '../core/observation.ts';
import type { Box } from '../core/geometry.ts';
import { distance2d, type Vec3 } from '../core/vec.ts';
import type { SimEvent } from '../sim/context.ts';
import type { GameMap } from '../sim/map/classroom.ts';
import { eyeHeight, poseOf } from '../sim/pose.ts';
import type { Rules, Side } from '../sim/rules.ts';
import {
  TEACHER_ID,
  type GameState,
  type Outcome,
  type Student,
  type TaskId,
} from '../sim/state.ts';
import {
  canPassNote,
  isTaskLeft,
  resolveInteraction,
  type Interaction,
} from '../sim/systems/interaction.ts';
import { aimedSlot, SNACKS, slotLook, slotPos, standingBooks } from '../sim/systems/desk.ts';
import { canUseItem, heldItem, offerFor } from '../sim/systems/items.ts';
import { nearestFreeSeat } from '../sim/systems/posture.ts';

export type { GameMap, Interaction, ItemId, Outcome, Side, SnackId, TaskId };

/** WorldView.self.id 为此值时，玩家扮演老师 */
export const TEACHER = TEACHER_ID;

export interface FigureView {
  id: string;
  pos: Vec3;
  yaw: number;
  pose: Pose;
  /** 手里拿的东西，近看能分辨 */
  prop: 'cup' | SnackId | 'phone' | 'note' | null;
  /** 头顶标记：学生方看到队友，老师方看到抓过的人 */
  marked: boolean;
}

/** 玩家看到的画面，按所属一方过滤。 */
export interface WorldView {
  teacher: { pos: Vec3; yaw: number; motion: TeacherMotion; stunned: boolean };
  students: FigureView[];
  thrown: { kind: 'chalk' | ItemId; pos: Vec3 }[];
  smokes: Vec3[];
  smokeRadius: number;
  /** 地上的香蕉皮 */
  peels: Vec3[];
  /** 立着的书 */
  books: Extent[];
  /** 自己抽屉里的零食，没开抽屉时为 null */
  drawer: DrawerView | null;
  self: { id: string; pos: Vec3; yaw: number; eyeHeight: number };
  /** 与 map.doors 一一对应 */
  doorsOpen: boolean[];
  /** 黑板上已有几幅涂鸦 */
  graffiti: number;
  /** 没收的零食还在办公室 */
  confiscated: boolean;
  /** 押送目的地，仅老师方有 */
  escortTo: { x: number; z: number } | null;
}

export type Extent = Pick<Box, 'min' | 'max'>;

export interface DrawerView {
  /** 打开后镜头该转向的方向 */
  look: { yaw: number; pitch: number };
  snacks: { id: SnackId; pos: Vec3; aimed: boolean; eating: boolean }[];
  offer: { id: OfferId; pos: Vec3; aimed: boolean } | null;
  /** 正在吹的泡泡大小 0–1 */
  bubble: number | null;
}

export type HudView = StudentHudView | TeacherHudView;

export interface TeacherHudView {
  side: 'teacher';
  timeLeft: number;
  score: number;
  targetScore: number;
  stamina: number;
  chalkReady: boolean;
  boardDue: number;
  /** 当前这次板书的完成度 0–1 */
  boardProgress: number;
  writing: boolean;
  canArrest: boolean;
  escorting: boolean;
  stunned: boolean;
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
  drawerOpen: boolean;
  bookUp: boolean;
  /** 正在写字装乖 */
  writing: boolean;
  arrests: number;
  /** 手里的道具 */
  item: ItemId | null;
  canUseItem: boolean;
  canPassNote: boolean;
  /** 纸条进度 0–1 */
  noteProgress: number;
  notesLeft: number;
  /** 按个人得分从高到低 */
  ranking: Rank[];
}

export interface Rank {
  id: string;
  /** 从 1 开始的队内编号 */
  number: number;
  points: number;
  body: Pose['body'];
  isSelf: boolean;
}

export interface ResultView {
  won: boolean;
  outcome: Outcome;
  score: number;
  targetScore: number;
  ranking: Rank[];
  tasks: Record<TaskId, number>;
  caught: number;
}

export type CueKind =
  | Exclude<SimEvent['type'], 'sound' | 'writingStopped'>
  | Extract<SimEvent, { type: 'sound' }>['tag'];

/** 需要让玩家听到或看到的瞬间。mine 表示发生在自己身上。 */
export interface Cue {
  kind: CueKind;
  pos: Vec3 | null;
  mine: boolean;
}

export function projectWorld(state: GameState, map: GameMap, rules: Rules): WorldView {
  const { teacher: t } = state;
  const asTeacher = state.controlled === TEACHER_ID;
  return {
    teacher: { pos: { ...t.pos }, yaw: t.yaw, motion: t.motion, stunned: t.stunSec > 0 },
    students: state.students.map((s) => ({
      id: s.id,
      pos: { ...s.pos },
      yaw: s.yaw,
      pose: poseOf(s),
      prop: propOf(s),
      marked: asTeacher ? s.caught > 0 : s.role === 'prankster',
    })),
    thrown: state.projectiles.map(({ kind, pos }) => ({ kind, pos: { ...pos } })),
    smokes: state.smokes.map((s) => ({ ...s.pos })),
    smokeRadius: rules.items.smoke.radius,
    peels: state.peels.map((p) => ({ ...p.pos })),
    books: standingBooks(state, map, rules).map(({ min, max }) => ({ min, max })),
    drawer: asTeacher ? null : drawerOf(state, getStudent(state, state.controlled), rules),
    self: asTeacher
      ? { id: TEACHER_ID, pos: { ...t.pos }, yaw: t.yaw, eyeHeight: rules.heights.teacherEye }
      : studentEye(getStudent(state, state.controlled), rules),
    doorsOpen: state.doors.map((d) => d.open),
    graffiti: state.tasksDone.graffiti,
    confiscated: isTaskLeft(state, rules, 'confiscated'),
    escortTo: asTeacher ? escortZone(state, map) : null,
  };
}

function drawerOf(state: GameState, s: Student, rules: Rules): DrawerView | null {
  if (!s.drawerOpen) return null;
  const offer = offerFor(state, s);
  const aimed = aimedSlot(rules, s, offer !== null);
  return {
    look: slotLook(rules, s.pos, 'cola'),
    snacks: SNACKS.filter((id) => !s.eaten.includes(id)).map((id) => ({
      id,
      pos: slotPos(rules, s.pos, id),
      aimed: id === aimed,
      eating: s.task.active && s.task.id === id,
    })),
    offer: offer && {
      id: offer,
      pos: slotPos(rules, s.pos, 'item'),
      aimed: aimed === 'item',
    },
    bubble: s.task.active && s.task.id === 'gum' ? s.task.sec / rules.tasks.gum.sec : null,
  };
}

function studentEye(s: Student, rules: Rules): WorldView['self'] {
  const height = eyeHeight(poseOf(s), rules.heights);
  return { id: s.id, pos: { ...s.pos }, yaw: s.yaw, eyeHeight: height };
}

const TASK_PROP: Record<TaskId, FigureView['prop']> = {
  chips: 'chips',
  cola: 'cola',
  burger: 'burger',
  gum: null,
  phone: 'phone',
  note: 'note',
  graffiti: null,
  confiscated: null,
};

function propOf(s: Student): FigureView['prop'] {
  if (s.task.active) return TASK_PROP[s.task.id];
  return s.fidget.id === 'drink' || s.fidget.id === 'sip' ? 'cup' : null;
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
    drawerOpen: self.drawerOpen,
    bookUp: self.bookUp,
    writing: self.noting,
    arrests: countArrests(state),
    item: heldItem(state, self),
    canUseItem: canUseItem(state, self),
    canPassNote: canPassNote(state, rules, self),
    noteProgress:
      self.task.active && self.task.id === 'note' ? self.task.sec / rules.tasks.note.sec : 0,
    notesLeft: (rules.taskLimit.note ?? 0) - state.tasksDone.note,
    ranking: rank(state),
  };
}

function rank(state: GameState): Rank[] {
  return state.students
    .filter((s) => s.role === 'prankster')
    .map((s, i) => ({
      id: s.id,
      number: i + 1,
      points: s.points,
      body: poseOf(s).body,
      isSelf: s.id === state.controlled,
    }))
    .sort((a, b) => b.points - a.points);
}

function countArrests(state: GameState): number {
  return state.students.reduce((n, s) => n + s.caught, 0);
}

function projectTeacherHud(state: GameState, rules: Rules): TeacherHudView {
  const { teacher: t } = state;
  const { chalk, boardDuty, maxStamina, arrestRange } = rules.teacher;
  return {
    side: 'teacher',
    timeLeft: state.timeLeft,
    score: state.score,
    targetScore: rules.match.targetScore,
    stamina: t.stamina / maxStamina,
    chalkReady: t.chalkCooldown <= 0 && t.stamina >= chalk.cost,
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
    arrests: countArrests(state),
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
    ranking: rank(state),
    tasks: { ...state.tasksDone },
    caught: countArrests(state),
  };
}

/** 告诉老师这些等于替他抓人 */
const HIDDEN_FROM_TEACHER: ReadonlySet<SimEvent['type']> = new Set(['taskDone', 'standBlocked']);

export function projectCues(events: readonly SimEvent[], selfId: string): Cue[] {
  return events.flatMap((e): Cue[] => {
    if (e.type === 'writingStopped') return [];
    if (selfId === TEACHER_ID && HIDDEN_FROM_TEACHER.has(e.type)) return [];
    if (e.type === 'sound') {
      return [{ kind: e.tag, pos: e.pos, mine: false }];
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
