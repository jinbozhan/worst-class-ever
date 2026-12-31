import type { ItemId, PranksterObservation } from '../../core/observation.ts';
import { distance2d, yawTo, type Vec3 } from '../../core/vec.ts';

const EYE = 1.2;
const CHEST = 1.2;
/** 平抛大约落在这么远；目标更近就低头扔 */
const REACH = { smoke: 4.5, banana: 3.6 };

/** 麻醉针瞄人；烟雾弹和香蕉皮扔在自己与老师之间。凭手感估计，不求精确。 */
export function aimItem(
  item: ItemId,
  from: Vec3,
  teacher: PranksterObservation['teacher'],
): { yaw: number; pitch: number } {
  const yaw = yawTo(from, teacher.pos);
  const dist = distance2d(from, teacher.pos);
  if (item === 'dart') {
    return { yaw, pitch: Math.atan2(teacher.pos.y + CHEST - from.y - EYE, dist) };
  }
  const goal = dist * (item === 'smoke' ? 0.5 : 0.7);
  return { yaw, pitch: -Math.atan2(EYE * Math.max(0, 1 - goal / REACH[item]), goal) };
}
