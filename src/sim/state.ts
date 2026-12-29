import type { TeacherMotion } from '../core/observation.ts';
import { deriveRng, range, type RngState } from '../core/rng.ts';
import type { Vec3 } from '../core/vec.ts';
import { floorHeight, type GameMap } from './map/classroom.ts';
import type { Rules } from './rules.ts';

export type TaskId = 'snack' | 'phone';
export type ItemId = 'plane' | 'smoke' | 'flash';
export type FidgetId = 'drink' | 'raiseHand' | 'bend' | 'whisper';

export type StudentStatus =
  | { kind: 'seated'; seat: number }
  | { kind: 'free'; stance: 'stand' | 'crawl' }
  | { kind: 'stunned'; left: number; resume: Resumable }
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
  peeking: boolean;
  /** 普通同学的无辜动作：正在做的，或距下一次的秒数 */
  fidget: { id: FidgetId | null; left: number };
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
  escorting: string | null;
}

export interface Projectile {
  kind: 'chalk' | ItemId;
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
  /** 玩家正在操作的捣蛋学生 */
  controlled: string;
  items: Record<ItemId, number>;
  allCaughtSec: number;
  classRng: RngState;
  teacher: Teacher;
  students: Student[];
  projectiles: Projectile[];
  smokes: Smoke[];
}

export const TEACHER_ID = 'teacher';

export function createState(map: GameMap, rules: Rules, seed: number): GameState {
  const classRng = deriveRng(seed, 'class');
  const seatsOf = (owner: Student['role']) => map.seats.filter((s) => s.owner === owner);
  const { x, z } = map.boardSpot;
  return {
    step: 0,
    timeLeft: rules.match.durationSec,
    score: 0,
    tasksDone: { snack: 0, phone: 0 },
    escapes: 0,
    outcome: null,
    controlled: 'p0',
    items: { ...rules.items.stock },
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
      blindSec: 0,
      escorting: null,
    },
    students: [
      ...seatsOf('prankster').map((s, i) => createStudent(`p${i}`, 'prankster', s, 0)),
      ...seatsOf('classmate').map((s) =>
        createStudent(`c${s.index}`, 'classmate', s, range(classRng, 0, rules.fidget.everySec[1])),
      ),
    ],
    projectiles: [],
    smokes: [],
  };
}

function createStudent(
  id: string,
  role: Student['role'],
  seat: { index: number; x: number; z: number },
  firstFidgetSec: number,
): Student {
  const pos = { x: seat.x, y: 0, z: seat.z };
  return {
    id,
    role,
    seat: seat.index,
    pos,
    yaw: 0,
    status: { kind: 'seated', seat: seat.index },
    task: { id: 'snack', sec: 0, active: false },
    noting: false,
    peeking: false,
    fidget: { id: null, left: firstFidgetSec },
    caught: 0,
    suspicion: 0,
    seen: false,
    lastSeen: { ...pos },
  };
}

export function isResumable(status: StudentStatus): status is Resumable {
  return status.kind === 'seated' || status.kind === 'free';
}
