import { canSee, crossesSphere } from '../../core/geometry.ts';
import type { Pose } from '../../core/observation.ts';
import { angleDelta, distance2d, yawTo, type Vec3 } from '../../core/vec.ts';
import type { StepContext } from '../context.ts';
import type { GameMap } from '../map/classroom.ts';
import { bodyPoints, poseOf, suspects } from '../pose.ts';
import type { Rules } from '../rules.ts';
import type { GameState, Student } from '../state.ts';
import { standingBooks } from './desk.ts';
import { closedDoors } from './doors.ts';

/** 看书的封面时，取点略微离开书本身 */
const COVER_GAP = 0.02;

export function perceptionSystem({ state, map, rules, dt }: StepContext): void {
  const { everySteps, max } = rules.suspicion;
  if (state.step % everySteps !== 0) return;
  const sec = dt * everySteps;
  const see = createSight(state, map, rules);
  for (const s of state.students) {
    const pose = poseOf(s);
    s.seen = bodyPoints(pose, s.pos, rules.heights).some(see);
    if (s.seen) s.lastSeen = { ...s.pos };
    const rate = suspicionRate(pose, s.pos, state.teacher.pos, rules, see);
    const next = rate > 0 ? s.suspicion + rate * sec : calmDown(s, rules, see, sec);
    s.suspicion = Math.min(max, Math.max(0, next));
  }
}

/** 没有可疑动作时怀疑消退；但看得见立着的书，就停在一个低值。 */
function calmDown(s: Student, rules: Rules, see: Sight, sec: number): number {
  const { decayPerSec, noteDecayMult, bookPerSec, bookMax } = rules.suspicion;
  const lower = s.suspicion - decayPerSec * (s.noting ? noteDecayMult : 1) * sec;
  if (!s.bookUp || s.status.kind !== 'seated') return lower;
  const { top, farZ } = rules.desk.book;
  if (!see({ x: s.pos.x, y: top, z: s.pos.z + farZ - COVER_GAP })) return lower;
  return s.suspicion < bookMax
    ? Math.min(bookMax, s.suspicion + bookPerSec * sec)
    : Math.max(bookMax, lower);
}

type Sight = (point: Vec3) => boolean;

export function createSight(state: GameState, map: GameMap, rules: Rules): Sight {
  const { teacher: t } = state;
  const blockers = [
    ...map.sightBlockers,
    ...closedDoors(state, map),
    ...standingBooks(state, map, rules),
  ];
  const eye = { x: t.pos.x, y: t.pos.y + rules.heights.teacherEye, z: t.pos.z };
  const halfFov = (rules.difficulty.fovDeg * Math.PI) / 360;
  const range = rules.suspicion.falloff.at(-1)?.within ?? 0;
  const { radius } = rules.items.smoke;
  return (point) =>
    // 晕着、滑倒时顾不上看
    t.stunSec <= 0 &&
    Math.abs(angleDelta(t.yaw, yawTo(eye, point))) <= halfFov &&
    canSee(eye, point, range, blockers) &&
    !state.smokes.some(({ pos }) => crossesSphere(eye, point, { center: pos, radius }));
}

/** 每秒怀疑增速，取最可疑的一处。只接收姿态与位置，从类型上就读不到身份。 */
export function suspicionRate(
  pose: Pose,
  pos: Vec3,
  teacherPos: Vec3,
  rules: Rules,
  see: Sight,
): number {
  const dist = distance2d(pos, teacherPos);
  const factor = rules.suspicion.falloff.find((f) => dist < f.within)?.factor ?? 0;
  if (factor === 0) return 0;
  const rates = suspects(pose, pos, rules).map(
    ({ points, perSec }) => (perSec * factor * points.filter(see).length) / points.length,
  );
  return Math.max(0, ...rates);
}
