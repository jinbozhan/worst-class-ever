import type { ItemId, SnackId, TeacherMotion } from '../core/observation.ts';
import { chance, deriveRng, next, range, type RngState } from '../core/rng.ts';
import type { Vec3 } from '../core/vec.ts';
import { floorHeight, type GameMap } from './map/classroom.ts';
import type { Rules, Side } from './rules.ts';

export type TaskId = keyof Rules['tasks'];
export type FidgetId = 'drink' | 'raiseHand' | 'bend' | 'whisper' | 'drawer' | 'sip';

export type StudentStatus =
  | { kind: 'seated'; seat: number }
  | { kind: 'free'; stance: 'stand' | 'crawl' }
  | { kind: 'stunned'; left: number; resume: Resumable }
  | { kind: 'escorted'; zone: number }
  | { kind: 'detained'; zone: number; rescue: number };

type Resumable = Extract<StudentStatus, { kind: 'seated' | 'free' }>;

export interface Student {
  id: string;
  role: 'prankster' | 'classmate';
  /** 自己的座位，坐下别处时随之改变 */
  seat: number;
  pos: Vec3;
  yaw: number;
  pitch: number;
  status: StudentStatus;
  task: { id: TaskId; sec: number; active: boolean };
  /** 个人得分 */
  points: number;
  noting: boolean;
  drawerOpen: boolean;
  /** 立在自己座位上；人离开后书仍立着 */
  bookUp: boolean;
  /** 吃掉的零食还要多久补上 */
  refill: Record<SnackId, number>;
  peeking: boolean;
  /** 无辜动作：正在做的，或距下一次的秒数 */
  fidget: { id: FidgetId | null; left: number };
  /** 没在忙时是否记笔记 */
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
  /** 距板书期限的秒数，仅玩家当老师时有效 */
  boardDue: number;
  escorting: string | null;
}

export interface Projectile {
  kind: 'chalk' | ItemId;
  pos: Vec3;
  vel: Vec3;
  /** 剩余飞行秒数 */
  left: number;
}

/** 玩家的道具，最多一件：在抽屉里等着拿，或在手里。 */
export interface Items {
  rng: RngState;
  /** 还要多久才能再抽 */
  waitSec: number;
  slot: { kind: 'empty' } | { kind: 'drawer' | 'hand'; item: ItemId };
}

/** 留在场上的烟雾或香蕉皮 */
export interface Lingering {
  pos: Vec3;
  left: number;
}

export interface Outcome {
  winner: 'teacher' | 'prankster';
  reason: 'targetReached' | 'timeUp' | 'allDetained';
}

/** 对局的唯一状态。只含可序列化数据。 */
export interface GameState {
  step: number;
  timeLeft: number;
  score: number;
  tasksDone: Record<TaskId, number>;
  outcome: Outcome | null;
  /** 玩家正在操作的人：某名捣蛋学生，或老师 */
  controlled: string;
  allCaughtSec: number;
  classRng: RngState;
  teacher: Teacher;
  students: Student[];
  projectiles: Projectile[];
  items: Items;
  smokes: Lingering[];
  peels: Lingering[];
  noteCooldown: number;
  doors: { open: boolean; idleSec: number }[];
}

export const TEACHER_ID = 'teacher';

export function createState(map: GameMap, rules: Rules, seed: number, side: Side): GameState {
  const classRng = deriveRng(seed, 'class');
  const seats = map.seats.filter((s) => s.taken);
  const pranksters = pick(seats, rules.pranksters, deriveRng(seed, 'seats'));
  // 第一排就在讲台眼前，不让玩家坐
  const own = pranksters.find((s) => s.row > 0) ?? pranksters[0];
  if (!own) throw new Error('Map has no seat for the player');
  const { x, z } = map.boardSpot;
  return {
    step: 0,
    timeLeft: rules.match.durationSec,
    score: 0,
    tasksDone: { chips: 0, cola: 0, burger: 0, phone: 0, note: 0, graffiti: 0, confiscated: 0 },
    outcome: null,
    controlled: side === 'teacher' ? TEACHER_ID : studentId(own.index),
    allCaughtSec: 0,
    classRng,
    teacher: {
      pos: { x, y: floorHeight(map, x, z), z },
      yaw: Math.PI,
      motion: 'idle',
      stamina: rules.teacher.maxStamina,
      writingSec: 0,
      chalkCooldown: 0,
      boostSec: 0,
      stunSec: 0,
      boardDue: rules.teacher.boardDuty.everySec,
      escorting: null,
    },
    // 按座位排列，顺序也不能透露身份
    students: seats.map((seat) =>
      createStudent(
        pranksters.includes(seat) ? 'prankster' : 'classmate',
        seat,
        range(classRng, 0, rules.fidget.everySec[1]),
        // 开局就掷，否则第一秒谁立着书就能认人
        chance(classRng, rules.fidget.bookProb) && (side === 'teacher' || seat !== own),
      ),
    ),
    projectiles: [],
    items: { rng: deriveRng(seed, 'items'), waitSec: 0, slot: { kind: 'empty' } },
    smokes: [],
    peels: [],
    noteCooldown: 0,
    doors: map.doors.map(() => ({ open: false, idleSec: 0 })),
  };
}

/** 不重复地随机选出 count 个。 */
function pick<T>(from: readonly T[], count: number, rng: RngState): T[] {
  const pool = [...from];
  const out: T[] = [];
  while (out.length < count && pool.length > 0) {
    out.push(...pool.splice(Math.floor(next(rng) * pool.length), 1));
  }
  return out;
}

/** 编号只含座位号，不透露身份。 */
export function studentId(seat: number): string {
  return `s${seat}`;
}

function createStudent(
  role: Student['role'],
  seat: { index: number; x: number; z: number },
  firstFidgetSec: number,
  bookUp: boolean,
): Student {
  const pos = { x: seat.x, y: 0, z: seat.z };
  return {
    id: studentId(seat.index),
    role,
    seat: seat.index,
    pos,
    yaw: 0,
    pitch: 0,
    status: { kind: 'seated', seat: seat.index },
    task: { id: 'chips', sec: 0, active: false },
    points: 0,
    noting: false,
    drawerOpen: false,
    bookUp,
    refill: { chips: 0, cola: 0, burger: 0 },
    peeking: false,
    fidget: { id: null, left: firstFidgetSec },
    studious: seat.index % 3 !== 0,
    caught: 0,
    suspicion: 0,
    seen: false,
    lastSeen: { ...pos },
  };
}
