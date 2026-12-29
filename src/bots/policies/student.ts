import { Held, idleCommand, Pressed, type Command } from '../../core/command.ts';
import type { NavGrid } from '../../core/nav.ts';
import type { PranksterObservation } from '../../core/observation.ts';
import { range, type RngState } from '../../core/rng.ts';
import { distance2d } from '../../core/vec.ts';
import { Navigator } from '../navigator.ts';

/** 平衡测试用的模拟玩家。 */
export type StudentPolicy = (obs: PranksterObservation, dt: number) => Command;
export type StudentPolicyName = 'idle' | 'reckless' | 'cautious' | 'skilled' | 'greedy';

const SIT_RANGE = 0.3;
const WALK_SPEED = 2.8;

export function createStudentPolicy(
  name: StudentPolicyName,
  nav: NavGrid,
  rng: RngState,
): StudentPolicy {
  switch (name) {
    case 'idle':
      return (obs) => idleCommand(obs.self.pose.body === 'seated' ? 0 : obs.teacher.yaw);
    case 'reckless':
      return () => ({ ...idleCommand(), held: Held.interact });
    case 'cautious':
      return careful(nav, rng, { reactionSec: [0.4, 1.2], stopAt: 20, keepAway: 5, brazen: false });
    case 'skilled':
      return careful(nav, rng, {
        reactionSec: [0.25, 0.8],
        stopAt: 50,
        keepAway: 3,
        brazen: false,
      });
    case 'greedy':
      return careful(nav, rng, { reactionSec: [0.25, 0.8], stopAt: 60, keepAway: 2, brazen: true });
  }
}

interface Style {
  /** 局势变化后多久才反应过来，每次随机 */
  reactionSec: readonly [number, number];
  /** 怀疑到多少就收手 */
  stopAt: number;
  /** 老师走进这个距离就收手 */
  keepAway: number;
  /** 被看见也继续，直到怀疑过高 */
  brazen: boolean;
}

/** 看不见就偷吃，被抓后趁板书开溜，然后走回座位。 */
function careful(nav: NavGrid, rng: RngState, style: Style): StudentPolicy {
  const navigator = new Navigator(nav);
  let working = false;
  let pending = 0;
  let reaction = range(rng, ...style.reactionSec);
  return ({ self, teacher, exposed }, dt) => {
    const { body } = self.pose;
    if (body === 'detained') {
      return { ...idleCommand(), held: teacher.motion === 'write' ? Held.interact : 0 };
    }
    if (body === 'standing') {
      if (distance2d(self.pos, self.seat) < SIT_RANGE) {
        return { ...idleCommand(), pressed: Pressed.sit };
      }
      const steer = navigator.moveTo({ pos: self.pos, yaw: 0 }, self.seat, WALK_SPEED, dt);
      return { ...idleCommand(), ...steer };
    }
    if (body === 'crawling') return { ...idleCommand(), pressed: Pressed.crawl };
    const safe =
      (style.brazen || !exposed) &&
      self.suspicion < style.stopAt &&
      distance2d(self.pos, teacher.pos) > style.keepAway;
    pending = safe === working ? 0 : pending + dt;
    if (pending >= reaction) {
      working = safe;
      pending = 0;
      reaction = range(rng, ...style.reactionSec);
    }
    return { ...idleCommand(), held: working ? Held.interact : Held.note };
  };
}
