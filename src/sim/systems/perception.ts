import { canSee, crossesSphere } from '../../core/geometry.ts';
import type { Pose } from '../../core/observation.ts';
import { angleDelta, distance2d, yawTo, type Vec3 } from '../../core/vec.ts';
import type { StepContext } from '../context.ts';
import type { GameMap } from '../map/classroom.ts';
import { bodyPoints, poseOf, suspiciousPoints } from '../pose.ts';
import type { Rules } from '../rules.ts';
import type { GameState } from '../state.ts';
import { closedDoors } from './doors.ts';

export function perceptionSystem({ state, map, rules, dt }: StepContext): void {
  const { everySteps, decayPerSec, noteDecayMult, max } = rules.suspicion;
  if (state.step % everySteps !== 0) return;
  const sec = dt * everySteps;
  const see = createSight(state, map, rules);
  for (const s of state.students) {
    const pose = poseOf(s);
    const hidden = s.hiddenSec > 0;
    s.seen = !hidden && bodyPoints(pose, s.pos, rules.heights).some(see);
    if (s.seen) s.lastSeen = { ...s.pos };
    const rate = hidden ? 0 : suspicionRate(pose, s.pos, state.teacher.pos, rules, see);
    const decay = decayPerSec * (s.noting ? noteDecayMult : 1);
    s.suspicion = Math.min(max, Math.max(0, s.suspicion + (rate > 0 ? rate : -decay) * sec));
  }
}

type Sight = (point: Vec3) => boolean;

export function createSight(state: GameState, map: GameMap, rules: Rules): Sight {
  const { teacher: t, smokes } = state;
  const blockers = [...map.sightBlockers, ...closedDoors(state, map)];
  const eye = { x: t.pos.x, y: t.pos.y + rules.heights.teacherEye, z: t.pos.z };
  const halfFov = (rules.difficulty.fovDeg * Math.PI) / 360;
  const range = rules.suspicion.falloff.at(-1)?.within ?? 0;
  const clouds = smokes.map((s) => ({ center: s.pos, radius: rules.items.smoke.radius }));
  if (t.blindSec > 0) return () => false;
  return (point) =>
    Math.abs(angleDelta(t.yaw, yawTo(eye, point))) <= halfFov &&
    canSee(eye, point, range, blockers) &&
    !clouds.some((c) => crossesSphere(eye, point, c));
}

/** 每秒怀疑增速。只接收姿态与位置，从类型上就读不到身份。 */
export function suspicionRate(
  pose: Pose,
  pos: Vec3,
  teacherPos: Vec3,
  rules: Rules,
  see: Sight,
): number {
  const points = suspiciousPoints(pose, pos, rules.heights);
  if (points.length === 0) return 0;
  const { handToMouthPerSec, whisperPerSec, standingPerSec, crawlingPerSec, falloff } =
    rules.suspicion;
  const dist = distance2d(pos, teacherPos);
  const factor = falloff.find((f) => dist < f.within)?.factor ?? 0;
  if (factor === 0) return 0;
  const base =
    pose.body === 'seated'
      ? pose.action === 'whisper'
        ? whisperPerSec
        : handToMouthPerSec
      : pose.body === 'standing'
        ? standingPerSec
        : crawlingPerSec;
  return (base * factor * points.filter(see).length) / points.length;
}
