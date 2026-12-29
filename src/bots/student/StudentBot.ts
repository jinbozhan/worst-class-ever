import { Held, idleCommand, Pressed, type Command } from '../../core/command.ts';
import type { NavGrid } from '../../core/nav.ts';
import type { PranksterObservation } from '../../core/observation.ts';
import { chance, range, type RngState } from '../../core/rng.ts';
import { distance2d } from '../../core/vec.ts';
import { Navigator } from '../navigator.ts';

export interface StudentBotConfig {
  /** 局势变化后多久才反应过来，每次随机 */
  reactionSec: readonly [number, number];
  /** 怀疑到多少就收手 */
  stopAt: number;
  /** 老师走进这个距离就收手 */
  keepAway: number;
  /** 被看见也继续，直到怀疑过高 */
  brazen: boolean;
  /** 作案时每秒走神的概率，走神期间不会收手 */
  slipPerSec: number;
  slipSec: readonly [number, number];
  /** 得手后歇多久 */
  restSec: number;
  /** 被盯着这么久后，钻到桌底玩手机 */
  hideAfterSec: number;
  /** 是否传纸条、离座去偷午饭和换粉笔 */
  errands: boolean;
  walkSpeed: number;
  crawlSpeed: number;
}

type Mate = PranksterObservation['mates'][number];

const SIT_RANGE = 0.3;
const RESCUE_RANGE = 1.1;
/** 老师离罚站的人这么远才敢去救，近到 ABORT 就撤 */
const RESCUE_START = 4.5;
const RESCUE_ABORT = 2.5;
/** 老师离目标和自己都这么远才离座，近到 ABORT 就放弃 */
const ERRAND_START = 6;
const ERRAND_ABORT = 3;
const ERRAND_RANGE = 0.85;
const ERRAND_COOLDOWN_SEC = 20;
const RESCUE_COOLDOWN_SEC = 5;
const PLANE_COOLDOWN_SEC = 10;
/** 朝教室后方近处扔，落点仍在讲台听得到的范围内 */
const PLANE_AIM = { yaw: Math.PI, pitch: -0.6 };
const FREE_BODIES: readonly string[] = ['seated', 'standing', 'crawling'];

/** 捣蛋学生的决策。AI 队友与平衡测试的模拟玩家共用，只是参数不同。 */
export class StudentBot {
  private working = false;
  private pending = 0;
  private reaction: number;
  private slipping = 0;
  private resting = 0;
  private lastProgress = 0;
  private watched = 0;
  private hiding = false;
  private errand: { x: number; z: number } | null = null;
  private errandCooldown = ERRAND_COOLDOWN_SEC;
  private rescuing: string | null = null;
  private rescueCooldown = 0;
  private planeCooldown = 0;
  private readonly cfg: StudentBotConfig;
  private readonly rng: RngState;
  private readonly nav: Navigator;

  constructor(cfg: StudentBotConfig, rng: RngState, nav: NavGrid) {
    this.cfg = cfg;
    this.rng = rng;
    this.nav = new Navigator(nav);
    this.reaction = range(rng, ...cfg.reactionSec);
  }

  get stuckCount(): number {
    return this.nav.stuckCount;
  }

  decide(obs: PranksterObservation, dt: number): Command {
    const { body } = obs.self.pose;
    this.rescueCooldown -= dt;
    this.planeCooldown -= dt;
    this.errandCooldown -= dt;
    // 被押走后位置和姿态都变了，旧路线不能再用
    if (!FREE_BODIES.includes(body)) this.nav.reset();
    if (body === 'detained') {
      return hold(obs.teacher.motion === 'write' ? Held.interact : Held.note);
    }
    if (!FREE_BODIES.includes(body)) return idleCommand();
    const mate = obs.mates.find((m) => m.body === 'detained');
    const helping = mate && this.help(obs, mate, dt);
    if (helping) return helping;
    this.rescuing = null;
    const running = this.cfg.errands && this.runErrand(obs, dt);
    if (running) return running;
    if (body === 'seated') return this.sit(obs, dt);
    return this.hiding && body === 'crawling' ? this.hide(obs, dt) : this.goHome(obs, dt);
  }

  /** 离得最近的去救，第二近的扔纸飞机引开老师。 */
  private help(obs: PranksterObservation, mate: Mate, dt: number): Command | null {
    const { self, teacher } = obs;
    const rank = obs.mates.filter(
      (m) => !m.playerControlled && FREE_BODIES.includes(m.body) && closer(m, self, mate),
    ).length;
    const teacherDist = distance2d(teacher.pos, mate.pos);
    if (rank === 1 && teacherDist < RESCUE_START && teacher.motion === 'idle') {
      return this.throwPlane(obs);
    }
    if (rank !== 0 || this.rescueCooldown > 0) return null;
    if (this.rescuing !== mate.id) {
      if (teacherDist < RESCUE_START || obs.exposed) return null;
      this.rescuing = mate.id;
    }
    if (teacherDist < RESCUE_ABORT || self.suspicion > this.cfg.stopAt) {
      this.rescueCooldown = RESCUE_COOLDOWN_SEC;
      return null;
    }
    if (self.pose.body !== 'crawling') return press(Pressed.crawl);
    if (distance2d(self.pos, mate.pos) <= RESCUE_RANGE) return hold(Held.interact);
    return this.crawl(self.pos, mate.pos, dt);
  }

  /** 趁老师走远，由离目标最近的人爬过去。 */
  private runErrand(obs: PranksterObservation, dt: number): Command | null {
    const { self, teacher } = obs;
    const current = this.errand;
    if (current) {
      const gone = !obs.errands.some((e) => distance2d(e, current) < 0.01);
      const danger =
        distance2d(self.pos, teacher.pos) < ERRAND_ABORT || self.suspicion > this.cfg.stopAt;
      if (gone || danger) {
        this.errand = null;
        this.errandCooldown = ERRAND_COOLDOWN_SEC;
        return null;
      }
      if (self.pose.body !== 'crawling') return press(Pressed.crawl);
      if (distance2d(self.pos, current) <= ERRAND_RANGE) return hold(Held.interact);
      return this.crawl(self.pos, current, dt);
    }
    if (this.errandCooldown > 0 || obs.exposed || self.pose.body !== 'seated') return null;
    this.errand =
      obs.errands.find(
        (e) =>
          distance2d(teacher.pos, e) > ERRAND_START &&
          distance2d(teacher.pos, self.pos) > ERRAND_START &&
          !obs.mates.some(
            (m) => FREE_BODIES.includes(m.body) && distance2d(m.pos, e) < distance2d(self.pos, e),
          ),
      ) ?? null;
    return null;
  }

  private throwPlane(obs: PranksterObservation): Command | null {
    if (obs.planes <= 0 || this.planeCooldown > 0 || obs.self.pose.body !== 'seated') return null;
    this.planeCooldown = PLANE_COOLDOWN_SEC;
    return { ...idleCommand(), ...PLANE_AIM, pressed: Pressed.throwPlane };
  }

  /** 看不见就偷吃，可疑了就装作记笔记，一直被盯着就钻桌底。 */
  private sit(obs: PranksterObservation, dt: number): Command {
    this.hiding = false;
    this.watched = obs.exposed ? this.watched + dt : 0;
    if (this.watched >= this.cfg.hideAfterSec && this.isFar(obs)) {
      this.watched = 0;
      this.hiding = true;
      this.working = false;
      return press(Pressed.crawl);
    }
    if (!this.sneak(obs, dt)) return hold(Held.note);
    return hold(this.cfg.errands && obs.canPassNote ? Held.passNote : Held.interact);
  }

  /** 桌底被看见、老师走近或玩够一次，就坐回去。 */
  private hide(obs: PranksterObservation, dt: number): Command {
    const finished = this.lastProgress > 0 && obs.self.progress === 0;
    const working = this.sneak(obs, dt);
    if (finished || obs.exposed || !this.isFar(obs)) {
      this.hiding = false;
      this.working = false;
    }
    return hold(working ? Held.interact : 0);
  }

  private isFar({ self, teacher }: PranksterObservation): boolean {
    return distance2d(self.pos, teacher.pos) > this.cfg.keepAway;
  }

  /** 此刻是否动手作案，含反应延迟、走神和歇息。 */
  private sneak(obs: PranksterObservation, dt: number): boolean {
    const { self, exposed } = obs;
    const { cfg, rng } = this;
    if (this.lastProgress > 0 && self.progress === 0) this.resting = cfg.restSec;
    this.lastProgress = self.progress;
    this.resting -= dt;
    this.slipping -= dt;
    if (this.working && this.slipping <= 0 && chance(rng, cfg.slipPerSec * dt)) {
      this.slipping = range(rng, ...cfg.slipSec);
    }
    const safe = (cfg.brazen || !exposed) && self.suspicion < cfg.stopAt && this.isFar(obs);
    this.pending = safe === this.working ? 0 : this.pending + dt;
    if (this.pending >= this.reaction && this.slipping <= 0) {
      this.working = safe;
      this.pending = 0;
      this.reaction = range(rng, ...cfg.reactionSec);
    }
    return this.working && this.resting <= 0;
  }

  private goHome({ self }: PranksterObservation, dt: number): Command {
    if (distance2d(self.pos, self.seat) < SIT_RANGE) return press(Pressed.sit);
    if (self.pose.body === 'crawling') return this.crawl(self.pos, self.seat, dt);
    const from = { pos: self.pos, yaw: 0 };
    return { ...idleCommand(), ...this.nav.moveTo(from, self.seat, this.cfg.walkSpeed, dt) };
  }

  private crawl(
    pos: PranksterObservation['self']['pos'],
    goal: { x: number; z: number },
    dt: number,
  ): Command {
    const steer = this.nav.moveTo({ pos, yaw: 0 }, goal, this.cfg.crawlSpeed, dt, 'crawl');
    return { ...idleCommand(), ...steer };
  }
}

/** a 是否比 b 离目标更近；一样近时按编号，保证全队判断一致。 */
function closer(a: Mate, b: PranksterObservation['self'], target: Mate): boolean {
  const da = distance2d(a.pos, target.pos);
  const db = distance2d(b.pos, target.pos);
  return da < db || (da === db && a.id < b.id);
}

function hold(held: number): Command {
  return { ...idleCommand(), held };
}

function press(pressed: number): Command {
  return { ...idleCommand(), pressed };
}
