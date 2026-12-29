import type { TeacherMotion } from '../core/observation.ts';
import type { Vec3 } from '../core/vec.ts';
import { floorHeight, type GameMap } from './map/classroom.ts';
import type { Rules } from './rules.ts';

export type TaskId = 'snack' | 'phone';

export type StudentStatus =
  | { kind: 'seated'; seat: number }
  | { kind: 'free'; stance: 'stand' | 'crawl' }
  | { kind: 'stunned'; left: number; resume: Resumable }
  | { kind: 'escorted'; zone: number }
  | { kind: 'detained'; zone: number; left: number; escape: number }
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
  escorting: string | null;
}

export interface Chalk {
  pos: Vec3;
  dir: Vec3;
  left: number;
}

export interface Outcome {
  winner: 'teacher' | 'prankster';
  reason: 'targetReached' | 'timeUp' | 'allExpelled';
}

/** 对局的唯一状态。只含可序列化数据。 */
export interface GameState {
  step: number;
  timeLeft: number;
  score: number;
  tasksDone: Record<TaskId, number>;
  escapes: number;
  outcome: Outcome | null;
  teacher: Teacher;
  students: Student[];
  chalks: Chalk[];
}

export const TEACHER_ID = 'teacher';
export const PLAYER_ID = 'p0';

export function createState(map: GameMap, rules: Rules): GameState {
  const playerSeat = map.seats.find((s) => s.owner === 'prankster');
  if (!playerSeat) throw new Error('Map has no prankster seat');
  const { x, z } = map.boardSpot;
  return {
    step: 0,
    timeLeft: rules.match.durationSec,
    score: 0,
    tasksDone: { snack: 0, phone: 0 },
    escapes: 0,
    outcome: null,
    teacher: {
      pos: { x, y: floorHeight(map, x, z), z },
      yaw: Math.PI,
      motion: 'idle',
      stamina: rules.teacher.maxStamina,
      writingSec: 0,
      chalkCooldown: 0,
      boostSec: 0,
      stunSec: 0,
      escorting: null,
    },
    students: [
      createStudent(PLAYER_ID, 'prankster', playerSeat),
      ...map.seats
        .filter((s) => s.owner === 'classmate')
        .map((s) => createStudent(`c${s.index}`, 'classmate', s)),
    ],
    chalks: [],
  };
}

function createStudent(
  id: string,
  role: Student['role'],
  seat: { index: number; x: number; z: number },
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
    caught: 0,
    suspicion: 0,
    seen: false,
    lastSeen: { ...pos },
  };
}

export function isResumable(status: StudentStatus): status is Resumable {
  return status.kind === 'seated' || status.kind === 'free';
}
