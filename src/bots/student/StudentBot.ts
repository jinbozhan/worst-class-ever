import { Held, idleCommand, Pressed, type Command } from '../../core/command.ts';
import type { NavGrid } from '../../core/nav.ts';
import type { PranksterObservation } from '../../core/observation.ts';
import { chance, next, range, type RngState } from '../../core/rng.ts';
import { angleDelta, distance2d } from '../../core/vec.ts';
import { aimItem } from './aimItem.ts';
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
  /** 歇着时是否一直写字；不写就和普通同学一样喝水、举手 */
  alwaysNotes: boolean;
  /** 是否传纸条、离座去办公室和写黑板 */
  errands: boolean;
  walkSpeed: number;
  crawlSpeed: number;
}

type Mate = PranksterObservation['mates'][number];
type Snack = PranksterObservation['self']['snacks'][number];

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
/** 薯片太响，老师比这近时不吃 */
const CHIPS_QUIET = 5.6;
/** 视角对准到这个程度才开吃 */
const AIMED = 0.05;
const TURN_RATE = 6;
/** 被盯着且老师在这个距离内，才舍得用道具 */
const ITEM_RANGE = [2, 7] as const;
/** 躲在桌底得手后少歇一会，否则老师一直盯着就能赢 */
const HIDDEN_REST = 0.2;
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
  private errand: PranksterObservation['errands'][number] | null = null;
  private errandCooldown = ERRAND_COOLDOWN_SEC;
  private rescuing: string | null = null;
  private rescueCooldown = 0;
  /** 抽屉是自己为偷吃打开的 */
  private opened = false;
  private snack: Snack['id'] | null = null;
  private look = { yaw: 0, pitch: 0 };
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
    this.errandCooldown -= dt;
    // 被押走后位置和姿态都变了，旧路线不能再用
    if (!FREE_BODIES.includes(body)) this.nav.reset();
    if (!FREE_BODIES.includes(body)) return idleCommand();
    // 玩家被抓后只能干等，先救玩家
    const caught = obs.mates.filter((m) => m.body === 'detained');
    const mate = caught.find((m) => m.playerControlled) ?? caught[0];
    const helping = mate && this.help(obs, mate, dt);
    if (helping) return helping;
    this.rescuing = null;
    const running = this.cfg.errands && this.runErrand(obs, dt);
    if (running) return running;
    if (body === 'seated') return this.sit(obs, dt);
    return this.hiding && body === 'crawling' ? this.hide(obs, dt) : this.goHome(obs, dt);
  }

  /** 离得最近的去救，趁老师走远或正在写字。 */
  private help(obs: PranksterObservation, mate: Mate, dt: number): Command | null {
    const { self, teacher } = obs;
    const rank = obs.mates.filter(
      (m) => !m.playerControlled && FREE_BODIES.includes(m.body) && closer(m, self, mate),
    ).length;
    const teacherDist = distance2d(teacher.pos, mate.pos);
    const writing = teacher.motion === 'write';
    if (rank !== 0 || this.rescueCooldown > 0) return null;
    if (this.rescuing !== mate.id) {
      if ((teacherDist < RESCUE_START && !writing) || obs.exposed) return null;
      this.rescuing = mate.id;
    }
    if ((teacherDist < RESCUE_ABORT && !writing) || self.suspicion > this.cfg.stopAt) {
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
      const there = distance2d(self.pos, current) <= ERRAND_RANGE;
      const body = there && current.standing ? 'standing' : 'crawling';
      if (self.pose.body !== body) return press(Pressed.crawl);
      if (there) return hold(Held.interact);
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

  /** 看不见就偷吃，可疑了就关抽屉装作写字，一直被盯着就钻桌底。 */
  private sit(obs: PranksterObservation, dt: number): Command {
    this.hiding = false;
    this.watched = obs.exposed ? this.watched + dt : 0;
    const using = this.useItem(obs, dt);
    if (using) return using;
    if (this.watched >= this.cfg.hideAfterSec && this.isFar(obs)) {
      this.watched = 0;
      this.hiding = true;
      this.working = false;
      return press(Pressed.crawl);
    }
    if (!this.sneak(obs, dt)) {
      this.look = { yaw: 0, pitch: 0 };
      return this.rest(obs);
    }
    if (this.cfg.errands && obs.canPassNote) return hold(Held.passNote);
    return this.eat(obs, dt);
  }

  /** 写一下字能关上抽屉。 */
  private rest({ self }: PranksterObservation): Command {
    const closing = self.pose.drawerOpen && this.opened;
    if (closing) this.opened = false;
    return closing || this.cfg.alwaysNotes ? hold(Held.note) : idleCommand();
  }

  /** 开抽屉，转头对准零食再吃。与玩家走同一套操作。 */
  private eat(obs: PranksterObservation, dt: number): Command {
    const snack = this.chooseSnack(obs);
    if (!snack) return this.rest(obs);
    if (!obs.self.pose.drawerOpen) {
      this.opened = true;
      return press(Pressed.drawer);
    }
    const ready = this.turnTo(obs.self.offer ?? snack, dt);
    return { ...hold(ready ? Held.interact : 0), ...this.look };
  }

  /** 手里有道具、又被老师盯着时用掉。 */
  private useItem({ self, teacher, exposed }: PranksterObservation, dt: number): Command | null {
    const dist = distance2d(self.pos, teacher.pos);
    if (!self.item || !exposed || self.pose.drawerOpen) return null;
    if (dist < ITEM_RANGE[0] || dist > ITEM_RANGE[1]) return null;
    const ready = this.turnTo(aimItem(self.item, self.pos, teacher), dt);
    return { ...(ready ? press(Pressed.useItem) : idleCommand()), ...this.look };
  }

  /** 转向目标，返回是否已对准。 */
  private turnTo(goal: { yaw: number; pitch: number }, dt: number): boolean {
    const turn = Math.min(1, TURN_RATE * dt);
    this.look.yaw += angleDelta(this.look.yaw, goal.yaw) * turn;
    this.look.pitch += (goal.pitch - this.look.pitch) * turn;
    const off = Math.hypot(angleDelta(this.look.yaw, goal.yaw), this.look.pitch - goal.pitch);
    return off < AIMED;
  }

  /** 选定后不再换，直到吃完；挑的时候避开会被听见的。 */
  private chooseSnack({ self, teacher }: PranksterObservation): Snack | undefined {
    const ready = self.snacks.filter((s) => s.ready);
    const current = ready.find((s) => s.id === this.snack);
    if (current) return current;
    const far = distance2d(self.pos, teacher.pos) > CHIPS_QUIET;
    const safe = ready.filter((s) => far || s.id !== 'chips');
    const chosen = safe[Math.floor(next(this.rng) * safe.length)];
    this.snack = chosen?.id ?? null;
    return chosen;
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
    if (this.lastProgress > 0 && self.progress === 0) {
      this.resting = cfg.restSec * (this.hiding ? HIDDEN_REST : 1);
    }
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
