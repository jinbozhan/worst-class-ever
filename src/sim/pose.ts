import type { Pose } from '../core/observation.ts';
import type { Vec3 } from '../core/vec.ts';
import type { Rules } from './rules.ts';
import type { Student } from './state.ts';

const FIDGET_ACTION = {
  drink: 'handToMouth',
  raiseHand: 'raiseHand',
  bend: 'bend',
  whisper: 'whisper',
} as const;
const TASK_ACTION = {
  snack: 'handToMouth',
  lunch: 'handToMouth',
  phone: 'lookDown',
  chalkSwap: 'lookDown',
  pliers: 'lookDown',
  // 与同学交头接耳看起来一样
  note: 'whisper',
} as const;
const FREE_BODY = { stand: 'standing', crawl: 'crawling' } as const;

export function poseOf(s: Student): Pose {
  const { status } = s;
  const body = status.kind === 'free' ? FREE_BODY[status.stance] : status.kind;
  if (s.task.active) return { body, action: TASK_ACTION[s.task.id] };
  if (s.noting) return { body, action: 'write' };
  if (s.peeking) return { body, action: 'peek' };
  return { body, action: s.fidget.id ? FIDGET_ACTION[s.fidget.id] : 'none' };
}

/** 判断是否被看见时要检查的身体部位。端坐时只有抬到嘴边的手可疑。 */
export function suspiciousPoints(pose: Pose, pos: Vec3, h: Rules['heights']): Vec3[] {
  const at = (y: number) => ({ x: pos.x, y: pos.y + y, z: pos.z });
  switch (pose.body) {
    case 'seated':
      return pose.action === 'handToMouth' || pose.action === 'whisper' ? [at(h.handToMouth)] : [];
    case 'standing':
      return [at(h.standEye), at(h.standTorso)];
    case 'crawling':
      return [at(crawlHeadHeight(pose, h)), at(h.crawlBody)];
    default:
      return [];
  }
}

/** 判断老师能否看到这个人（与是否可疑无关）。 */
export function bodyPoints(pose: Pose, pos: Vec3, h: Rules['heights']): Vec3[] {
  if (pose.body === 'expelled') return [];
  const heights =
    pose.body === 'seated'
      ? [h.seatedHead, h.seatedHand]
      : pose.body === 'crawling'
        ? [crawlHeadHeight(pose, h), h.crawlBody]
        : [h.standEye, h.standTorso];
  return heights.map((y) => ({ x: pos.x, y: pos.y + y, z: pos.z }));
}

function crawlHeadHeight(pose: Pose, h: Rules['heights']): number {
  if (pose.action === 'peek') return h.peekHead;
  return pose.action === 'lookDown' ? h.lookDownHead : h.crawlHead;
}

export function eyeHeight(pose: Pose, h: Rules['heights']): number {
  if (pose.body === 'seated') return h.seatedHead;
  if (pose.body !== 'crawling') return h.standEye;
  return pose.action === 'peek' ? h.peekEye : h.crawlBody;
}
