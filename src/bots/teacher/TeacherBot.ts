import { Held, idleCommand, Pressed, type Command } from '../../core/command.ts';
import type { NavGrid } from '../../core/nav.ts';
import type { TeacherObservation } from '../../core/observation.ts';
import { chance, range, type RngState } from '../../core/rng.ts';
import { angleDelta, distance2d, pitchTo, yawTo, type Vec3 } from '../../core/vec.ts';
import { Navigator, type Steering } from '../navigator.ts';
import type { TeacherConfig } from './config.ts';

type Mode =
  | { kind: 'lecture' }
  | { kind: 'patrol'; sec: number }
  | { kind: 'office'; leg: number }
  | { kind: 'board'; sec: number; feint: boolean; written: number; looked: number }
  | { kind: 'investigate'; at: Vec3; looked: number }
  | { kind: 'chase'; target: string; unseen: number }
  | { kind: 'escort' };

const ARRIVED = 0.15;
const FACING = 0.15;
const FACE_CLASS = Math.PI;
const FACE_BOARD = 0;
const INVESTIGATE_RANGE = 1.2;
const AIM = { standing: 1.0, crawling: 0.3, seated: 1.05 };

type Seen = TeacherObservation['students'][number];

/** AI 老师：讲课 → 巡逻 → 板书的节拍，被怀疑和声音打断。 */
export class TeacherBot {
  private mode: Mode = { kind: 'lecture' };
  private modeSec = 0;
  private sinceBoard = 0;
  private reacting = 0;
  private routeIndex = 0;
  private readonly cfg: TeacherConfig;
  private readonly rng: RngState;
  private readonly nav: Navigator;

  constructor(cfg: TeacherConfig, rng: RngState, nav: NavGrid) {
    this.cfg = cfg;
    this.rng = rng;
    this.nav = new Navigator(nav);
  }

  get modeKind(): Mode['kind'] {
    return this.mode.kind;
  }

  get stuckCount(): number {
    return this.nav.stuckCount;
  }

  decide(obs: TeacherObservation, dt: number): Command {
    this.modeSec += dt;
    this.sinceBoard += dt;
    if (obs.self.stunned) {
      const { yaw } = obs.self;
      // 站着不动，寻路才不会误以为卡住
      return { ...idleCommand(), ...this.nav.look(yaw, yaw, dt) };
    }
    this.transition(obs, dt);
    return this.act(obs, dt);
  }

  private enter(mode: Mode): void {
    this.mode = mode;
    this.modeSec = 0;
    this.nav.reset();
  }

  private transition(obs: TeacherObservation, dt: number): void {
    const { mode, cfg } = this;
    if (obs.self.escortTo) {
      if (mode.kind !== 'escort') this.enter({ kind: 'escort' });
      return;
    }
    if (mode.kind === 'escort') this.enter({ kind: 'lecture' });
    if (mode.kind === 'chase') {
      this.updateChase(mode, obs, dt);
      return;
    }
    if (this.startChase(obs, dt)) return;
    if (this.startInvestigation(obs)) return;
    if (mode.kind === 'board' || mode.kind === 'escort') return;
    if (mode.kind === 'office') {
      if (mode.leg >= cfg.officeRoute.length) this.enterBoard();
      return;
    }
    if (this.sinceBoard >= cfg.boardDueSec || obs.self.stamina < cfg.lowStamina) this.enterBoard();
    else if (mode.kind === 'lecture' && this.modeSec >= cfg.lectureSec) {
      if (chance(this.rng, cfg.officeProb)) this.enter({ kind: 'office', leg: 0 });
      else this.enter({ kind: 'patrol', sec: range(this.rng, ...cfg.patrolSec) });
    } else if (mode.kind === 'patrol' && this.modeSec >= mode.sec) this.enterBoard();
    else if (mode.kind === 'investigate' && this.investigationOver(mode)) {
      this.enter({ kind: 'lecture' });
    }
  }

  /** 回马枪只由概率决定，与学生在做什么无关。 */
  private enterBoard(): void {
    const { cfg, rng } = this;
    this.enter({
      kind: 'board',
      feint: chance(rng, cfg.feintProb),
      sec: range(rng, ...cfg.boardSec),
      written: 0,
      looked: 0,
    });
  }

  private startChase(obs: TeacherObservation, dt: number): boolean {
    const suspect = mostSuspicious(obs.students);
    if (!suspect || suspect.suspicion < this.cfg.chaseAt) {
      this.reacting = 0;
      return false;
    }
    this.reacting += dt;
    if (this.reacting < this.cfg.reactionSec) return false;
    this.reacting = 0;
    this.enter({ kind: 'chase', target: suspect.id, unseen: 0 });
    return true;
  }

  private startInvestigation(obs: TeacherObservation): boolean {
    const { cfg, mode } = this;
    const onBoard = mode.kind === 'board';
    const threshold = onBoard ? cfg.interruptBoardAt : cfg.ignoreBelow;
    const sound = obs.heard.find((h) => h.loudness >= threshold);
    const suspect = mostSuspicious(obs.students);
    const stare =
      !onBoard && mode.kind !== 'investigate' && suspect && suspect.suspicion >= cfg.stareAt;
    const at = sound?.pos ?? (stare ? suspect.pos : null);
    if (!at) return false;
    if (mode.kind === 'investigate') mode.at = { ...at };
    else this.enter({ kind: 'investigate', at: { ...at }, looked: 0 });
    return true;
  }

  private investigationOver(mode: Extract<Mode, { kind: 'investigate' }>): boolean {
    return mode.looked >= this.cfg.investigateLookSec || this.modeSec >= this.cfg.investigateMaxSec;
  }

  private updateChase(
    mode: Extract<Mode, { kind: 'chase' }>,
    obs: TeacherObservation,
    dt: number,
  ): void {
    const target = obs.students.find((s) => s.id === mode.target);
    mode.unseen = target?.pose ? 0 : mode.unseen + dt;
    const gone = target?.pose?.body === 'detained';
    if (!target || gone || mode.unseen > this.cfg.loseSightSec) this.enter({ kind: 'lecture' });
    else if (obs.self.stamina < this.cfg.lowStamina && target.pose?.body !== 'stunned') {
      this.enterBoard();
    }
  }

  private act(obs: TeacherObservation, dt: number): Command {
    const { mode, cfg } = this;
    const { self } = obs;
    switch (mode.kind) {
      case 'lecture': {
        if (distance2d(self.pos, cfg.boardSpot) > ARRIVED)
          return this.walk(self, cfg.boardSpot, dt);
        const sweep = FACE_CLASS + Math.sin(this.modeSec * 0.8) * 0.9;
        return command(this.nav.look(self.yaw, sweep, dt));
      }
      case 'patrol':
        return this.actPatrol(self, dt);
      case 'office': {
        const goal = cfg.officeRoute[mode.leg];
        if (!goal) return command(idle(self.yaw));
        if (distance2d(self.pos, goal) <= ARRIVED) mode.leg += 1;
        return this.walk(self, goal, dt);
      }
      case 'board':
        return this.actBoard(mode, self, dt);
      case 'investigate': {
        if (distance2d(self.pos, mode.at) > INVESTIGATE_RANGE) return this.walk(self, mode.at, dt);
        mode.looked += dt;
        return command(this.nav.look(self.yaw, yawTo(self.pos, mode.at), dt));
      }
      case 'chase':
        return this.actChase(mode, obs, dt);
      case 'escort':
        return self.escortTo ? this.walk(self, self.escortTo, dt) : command(idle(self.yaw));
    }
  }

  private actPatrol(self: TeacherObservation['self'], dt: number): Command {
    const { patrolRoute } = this.cfg;
    const goal = patrolRoute[this.routeIndex % patrolRoute.length];
    if (!goal) return command(idle(self.yaw));
    if (distance2d(self.pos, goal) <= ARRIVED) this.routeIndex += 1;
    return this.walk(self, goal, dt);
  }

  private actBoard(
    mode: Extract<Mode, { kind: 'board' }>,
    self: TeacherObservation['self'],
    dt: number,
  ): Command {
    const { cfg } = this;
    if (distance2d(self.pos, cfg.boardSpot) > ARRIVED) return this.walk(self, cfg.boardSpot, dt);
    this.sinceBoard = 0;
    if (mode.feint && mode.written >= cfg.feintAfterSec) {
      mode.looked += dt;
      if (mode.looked >= cfg.feintLookSec) this.enter({ kind: 'lecture' });
      return command(this.nav.look(self.yaw, FACE_CLASS, dt));
    }
    if (self.writing) mode.written += dt;
    if (mode.written >= mode.sec) this.enter({ kind: 'lecture' });
    return command(this.nav.look(self.yaw, FACE_BOARD, dt), { held: Held.write });
  }

  private actChase(
    mode: Extract<Mode, { kind: 'chase' }>,
    obs: TeacherObservation,
    dt: number,
  ): Command {
    const { cfg } = this;
    const { self } = obs;
    const target = obs.students.find((s) => s.id === mode.target);
    if (!target) return command(idle(self.yaw));
    const dist = distance2d(self.pos, target.pos);
    const body = target.pose?.body;
    if (body === 'stunned' && dist < cfg.arrestRange) {
      const steer = this.nav.look(self.yaw, yawTo(self.pos, target.pos), dt);
      const facing = Math.abs(angleDelta(self.yaw, yawTo(self.pos, target.pos))) < FACING;
      return command(steer, { pressed: facing ? Pressed.arrest : 0 });
    }
    const steer = this.nav.moveTo(self, target.pos, cfg.sprintSpeed, dt);
    const canThrow = self.chalkReady && dist < cfg.throwRange;
    if (canThrow && (body === 'seated' || body === 'standing' || body === 'crawling')) {
      const shot = aimed(steer, self.pos, target.pos, cfg.eyeHeight, AIM[body]);
      if (cfg.aimError > 0) shot.yaw += range(this.rng, -cfg.aimError, cfg.aimError);
      return shot;
    }
    return command(steer, { held: Held.sprint });
  }

  private walk(
    self: TeacherObservation['self'],
    goal: { x: number; z: number },
    dt: number,
  ): Command {
    return command(this.nav.moveTo(self, goal, this.cfg.walkSpeed, dt));
  }
}

function mostSuspicious(students: readonly Seen[]): Seen | null {
  let best: Seen | null = null;
  for (const s of students) {
    if (s.suspicion > (best?.suspicion ?? 0)) best = s;
  }
  return best;
}

function idle(yaw: number): Steering {
  return { moveX: 0, moveZ: 0, yaw };
}

function command(steer: Steering, buttons: { held?: number; pressed?: number } = {}): Command {
  return { ...steer, pitch: 0, held: 0, pressed: 0, ...buttons };
}

function aimed(steer: Steering, from: Vec3, to: Vec3, eye: number, height: number): Command {
  const origin = { ...from, y: from.y + eye };
  const target = { ...to, y: to.y + height };
  return {
    // 出手的一步停下瞄准，朝向直接对准目标
    moveX: 0,
    moveZ: 0,
    yaw: yawTo(origin, target),
    pitch: pitchTo(origin, target),
    held: steer.moveZ > 0 ? Held.sprint : 0,
    pressed: Pressed.throwChalk,
  };
}
