import type { Pose } from '../core/observation.ts';
import type { Vec3 } from '../core/vec.ts';
import type { Rules } from './rules.ts';
import type { Student } from './state.ts';
import { slotPos } from './systems/desk.ts';

const FIDGET_ACTION = {
  drink: 'handToMouth',
  // 从抽屉拿出水喝，远看和偷吃一样
  sip: 'handToMouth',
  raiseHand: 'raiseHand',
  bend: 'bend',
  whisper: 'whisper',
  drawer: 'none',
} as const;
const TASK_ACTION = {
  chips: 'handToMouth',
  cola: 'handToMouth',
  burger: 'handToMouth',
  gum: 'handToMouth',
  phone: 'lookDown',
  graffiti: 'raiseHand',
  confiscated: 'lookDown',
  // 与同学交头接耳看起来一样
  note: 'whisper',
} as const;
const FREE_BODY = { stand: 'standing', crawl: 'crawling' } as const;

export function poseOf(s: Student): Pose {
  const { status, bookUp, drawerOpen } = s;
  const body = status.kind === 'free' ? FREE_BODY[status.stance] : status.kind;
  return { body, action: actionOf(s), bookUp, drawerOpen };
}

function actionOf(s: Student): Pose['action'] {
  if (s.task.active) return TASK_ACTION[s.task.id];
  if (s.noting) return 'write';
  if (s.peeking) return 'peek';
  return s.fidget.id ? FIDGET_ACTION[s.fidget.id] : 'none';
}

/** 一处可疑的地方：看见这些点越多，怀疑涨得越快。 */
export interface Suspect {
  points: Vec3[];
  perSec: number;
}

export function suspects(pose: Pose, pos: Vec3, rules: Rules): Suspect[] {
  const { heights: h, suspicion: r } = rules;
  const at = (y: number) => ({ x: pos.x, y: pos.y + y, z: pos.z });
  switch (pose.body) {
    case 'seated': {
      const out: Suspect[] = [];
      const hand = [at(h.handToMouth)];
      if (pose.action === 'handToMouth') out.push({ points: hand, perSec: r.handToMouthPerSec });
      if (pose.action === 'whisper') out.push({ points: hand, perSec: r.whisperPerSec });
      if (pose.drawerOpen) {
        out.push({ points: [slotPos(rules, pos, 'cola')], perSec: r.drawerPerSec });
      }
      return out;
    }
    case 'standing':
      return [{ points: [at(h.standEye), at(h.standTorso)], perSec: r.standingPerSec }];
    case 'crawling':
      return [
        { points: [at(crawlHeadHeight(pose, h)), at(h.crawlBody)], perSec: r.crawlingPerSec },
      ];
    default:
      return [];
  }
}

/** 判断老师能否看到这个人（与是否可疑无关）。 */
export function bodyPoints(pose: Pose, pos: Vec3, h: Rules['heights']): Vec3[] {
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
