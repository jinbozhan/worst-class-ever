import type { NavGrid, NavLayer } from '../core/nav.ts';
import { angleDelta, clamp, distance2d, yawTo, type Vec3 } from '../core/vec.ts';

const REPATH_DISTANCE = 0.5;
const WAYPOINT_REACHED = 0.08;
const STUCK_CHECK_SEC = 2;
const STUCK_DISTANCE = 0.05;
const TURN_PER_SEC = 8;

export interface Steering {
  moveX: number;
  moveZ: number;
  yaw: number;
}

/** 把“走到某处”变成逐步的移动命令，与玩家受同样的碰撞约束。 */
export class Navigator {
  /** 想走却没走动的次数，正常应为 0 */
  stuckCount = 0;
  private path: Vec3[] = [];
  private goal: Vec3 | null = null;
  private layer: NavLayer = 'stand';
  private anchor: Vec3 | null = null;
  private anchorSec = 0;
  private readonly nav: NavGrid;

  constructor(nav: NavGrid) {
    this.nav = nav;
  }

  /** 不移动，只转头。 */
  look(currentYaw: number, targetYaw: number, dt: number): Steering {
    this.anchor = null;
    return { moveX: 0, moveZ: 0, yaw: turn(currentYaw, targetYaw, dt) };
  }

  moveTo(
    from: { pos: Vec3; yaw: number },
    goal: { x: number; z: number },
    speed: number,
    dt: number,
    layer: NavLayer = 'stand',
  ): Steering {
    const changed =
      layer !== this.layer || (this.goal !== null && distance2d(this.goal, goal) > REPATH_DISTANCE);
    if (!this.goal || changed || this.isStuck(from.pos, dt)) {
      this.layer = layer;
      this.goal = { x: goal.x, y: 0, z: goal.z };
      this.path = this.nav.findPath(from.pos, this.goal, layer)?.slice(1) ?? [];
      // 网格终点只是最近的格心，能直接站上去的目标要走到精确位置
      if (this.nav.isWalkable(goal, layer)) this.path.push(this.goal);
    }
    while (this.path[0] && distance2d(from.pos, this.path[0]) < WAYPOINT_REACHED) this.path.shift();
    const next = this.path[0];
    if (!next) return this.look(from.yaw, yawTo(from.pos, this.goal), dt);

    const heading = yawTo(from.pos, next);
    const yaw = turn(from.yaw, heading, dt);
    const size = clamp(distance2d(from.pos, next) / (speed * dt), 0, 1);
    const offset = angleDelta(yaw, heading);
    return { moveX: -Math.sin(offset) * size, moveZ: Math.cos(offset) * size, yaw };
  }

  reset(): void {
    this.goal = null;
    this.path = [];
    this.anchor = null;
  }

  private isStuck(pos: Vec3, dt: number): boolean {
    if (!this.anchor || distance2d(this.anchor, pos) > STUCK_DISTANCE) {
      this.anchor = { ...pos };
      this.anchorSec = 0;
      return false;
    }
    if (this.path.length === 0) return false;
    this.anchorSec += dt;
    if (this.anchorSec < STUCK_CHECK_SEC) return false;
    this.stuckCount += 1;
    this.anchorSec = 0;
    return true;
  }
}

function turn(from: number, to: number, dt: number): number {
  const limit = TURN_PER_SEC * dt;
  return from + clamp(angleDelta(from, to), -limit, limit);
}
