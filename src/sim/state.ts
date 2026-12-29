import type { TeacherMotion } from '../core/observation.ts';
import { deriveRng, range, type RngState } from '../core/rng.ts';
import type { Vec3 } from '../core/vec.ts';
import { floorHeight, type GameMap } from './map/classroom.ts';
import type { Rules, Side } from './rules.ts';

export type TaskId = keyof Rules['tasks'];
export type ThrownItem = keyof Rules['items']['speed'];
export type ItemId = keyof Rules['items']['stock'];
export type FidgetId = 'drink' | 'raiseHand' | 'bend' | 'whisper';

export type StudentStatus =
  | { kind: 'seated'; seat: number }
  | { kind: 'free'; stance: 'stand' | 'crawl' }
  | { kind: 'stunned'; left: number; resume: Resumable }
  | { kind: 'called'; left: number; resume: Resumable }
  | { kind: 'escorted'; zone: number }
  | { kind: 'detained'; zone: number; left: number; escape: number; rescue: number }
  | { kind: 'expelled' };

export type Resumable = Extract<StudentStatus, { kind: 'seated' | 'free' }>;

export interface Student {
  id: string;
  role: 'prankster' | 'classmate';
  /** 自己的座位，坐下别处时随之改变 */
  seat: number;
  pos: Vec3;
  yaw: number;
  status: StudentStatus;
  task: { id: TaskId; sec: number; active: boolean };
  noting: boolean;
  /** 隐身喷雾剩余秒数 */
  hiddenSec: number;
  peeking: boolean;
  /** 普通同学的无辜动作：正在做的，或距下一次的秒数 */
  fidget: { id: FidgetId | null; left: number };
  /** 普通同学此刻是否在记笔记；若只有捣蛋学生记，老师一眼就能认出 */
  studious: boolean;
  caught: number;
  suspicion: number;
  /** 老师上一次感知时能否看见，以及最后看见的位置 */
  seen: boolean;
  lastSeen: Vec3;
}

export interface Teacher {
  pos: Vec3;
  yaw: number;
  motion: TeacherMotion;
  stamina: number;
  /** 连续写板书的秒数，停笔归零 */
  writingSec: number;
  chalkCooldown: number;
  boostSec: number;
  stunSec: number;
  blindSec: number;
  eraserCooldown: number;
  /** 距板书期限的秒数，仅玩家当老师时有效 */
  boardDue: number;
  rollCallCooldown: number;
  radarCooldown: number;
  radarSec: number;
  escorting: string | null;
}

export interface Projectile {
  kind: 'chalk' | 'eraser' | ThrownItem;
  pos: Vec3;
  vel: Vec3;
  /** 剩余飞行秒数 */
  left: number;
}

export interface Smoke {
  pos: Vec3;
  left: number;
}

export interface Outcome {
  winner: 'teacher' | 'prankster';
  reason: 'targetReached' | 'timeUp' | 'allExpelled' | 'allDetained';
}

/** 对局的唯一状态。只含可序列化数据。 */
export interface GameState {
  step: number;
  timeLeft: number;
  score: number;
  tasksDone: Record<TaskId, number>;
  escapes: number;
  outcome: Outcome | null;
  /** 玩家正在操作的人：某名捣蛋学生，或老师 */
  controlled: string;
  items: Record<ItemId, number>;
  allCaughtSec: number;
  classRng: RngState;
  rollCallRng: RngState;
  /** 声源雷达标出的位置 */
  pings: { pos: Vec3; left: number }[];
  teacher: Teacher;
  students: Student[];
  projectiles: Projectile[];
  smokes: Smoke[];
  noteCooldown: number;
  pliersCooldown: number;
  doors: { open: boolean; idleSec: number }[];
}

export const TEACHER_ID = 'teacher';

export function createState(map: GameMap, rules: Rules, seed: number, side: Side): GameState {
  const classRng = deriveRng(seed, 'class');
  const players = map.seats.filter((s) => s.owner !== 'none');
  const firstPrankster = players.find((s) => s.owner === 'prankster');
  if (!firstPrankster) throw new Error('Map has no prankster seat');
  const { x, z } = map.boardSpot;
  return {
    step: 0,
    timeLeft: rules.match.durationSec,
    score: 0,
    tasksDone: { snack: 0, phone: 0, note: 0, chalkSwap: 0, lunch: 0, pliers: 0 },
    escapes: 0,
    outcome: null,
    controlled: side === 'teacher' ? TEACHER_ID : studentId(firstPrankster.index),
    items: { ...rules.items.stock },
    allCaughtSec: 0,
    classRng,
    rollCallRng: deriveRng(seed, 'rollCall'),
    pings: [],
    teacher: {
      pos: { x, y: floorHeight(map, x, z), z },
      yaw: Math.PI,
      motion: 'idle',
      stamina: rules.teacher.maxStamina,
      writingSec: 0,
      chalkCooldown: 0,
      boostSec: 0,
      stunSec: 0,
      blindSec: 0,
      eraserCooldown: 0,
      boardDue: rules.teacher.boardDuty.everySec,
      rollCallCooldown: 0,
      radarCooldown: 0,
      radarSec: 0,
      escorting: null,
    },
    // 按座位排列，顺序也不能透露身份
    students: players.map((seat) =>
      createStudent(
        seat.owner === 'prankster' ? 'prankster' : 'classmate',
        seat,
        range(classRng, 0, rules.fidget.everySec[1]),
      ),
    ),
    projectiles: [],
    smokes: [],
    noteCooldown: 0,
    pliersCooldown: 0,
    doors: map.doors.map(() => ({ open: false, idleSec: 0 })),
  };
}

/** 编号只含座位号，不透露身份。 */
export function studentId(seat: number): string {
  return `s${seat}`;
}

function createStudent(
  role: Student['role'],
  seat: { index: number; x: number; z: number },
  firstFidgetSec: number,
): Student {
  const pos = { x: seat.x, y: 0, z: seat.z };
  return {
    id: studentId(seat.index),
    role,
    seat: seat.index,
    pos,
    yaw: 0,
    status: { kind: 'seated', seat: seat.index },
    task: { id: 'snack', sec: 0, active: false },
    noting: false,
    hiddenSec: 0,
    peeking: false,
    fidget: { id: null, left: firstFidgetSec },
    studious: seat.index % 3 !== 0,
    caught: 0,
    suspicion: 0,
    seen: false,
    lastSeen: { ...pos },
  };
}

export function isResumable(status: StudentStatus): status is Resumable {
  return status.kind === 'seated' || status.kind === 'free';
}
