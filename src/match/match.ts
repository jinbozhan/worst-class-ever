import { MATE } from '../bots/student/config.ts';
import { StudentBot } from '../bots/student/StudentBot.ts';
import { TeacherBot } from '../bots/teacher/TeacherBot.ts';
import type { TeacherConfig } from '../bots/teacher/config.ts';
import type { Command } from '../core/command.ts';
import type { TeacherObservation } from '../core/observation.ts';
import { NavGrid } from '../core/nav.ts';
import { deriveRng } from '../core/rng.ts';
import type { SimEvent } from '../sim/context.ts';
import { CELL, createClassroom, NAV_BOUNDS, type GameMap } from '../sim/map/classroom.ts';
import { observeAsPrankster, observeAsTeacher } from '../sim/observe.ts';
import { createRules, STEP_SEC, type Difficulty, type Rules, type Side } from '../sim/rules.ts';
import { createState, TEACHER_ID, type GameState } from '../sim/state.ts';
import { step } from '../sim/step.ts';

export interface MatchConfig {
  seed: number;
  difficulty: Difficulty;
  /** 默认扮演捣蛋学生 */
  side?: Side;
  durationSec?: number;
  targetScore?: number;
}

/** 一局比赛：把观察交给 AI，把命令交给规则。相同配置与玩家命令得到相同结果。 */
export class Match {
  readonly map: GameMap;
  readonly rules: Rules;
  readonly nav: NavGrid;
  readonly state: GameState;
  readonly teacher: TeacherBot;
  readonly mates: ReadonlyMap<string, StudentBot>;
  readonly config: MatchConfig;
  private lastEvents: readonly SimEvent[] = [];

  constructor(config: MatchConfig) {
    this.config = config;
    const { durationSec, targetScore } = config;
    this.rules = createRules(config.difficulty, config.side, {
      ...(durationSec !== undefined && { durationSec }),
      ...(targetScore !== undefined && { targetScore }),
    });
    this.map = createClassroom();
    this.nav = new NavGrid(NAV_BOUNDS, CELL, this.map.boxes, this.rules.bodies);
    this.state = createState(this.map, this.rules, config.seed, config.side ?? 'prankster');
    this.teacher = new TeacherBot(
      this.teacherConfig(),
      deriveRng(config.seed, 'teacher'),
      this.nav,
    );
    this.mates = new Map(
      this.state.students
        .filter((s) => s.role === 'prankster')
        .map((s) => [
          s.id,
          new StudentBot(
            { ...MATE, errands: config.side === 'teacher' },
            deriveRng(config.seed, s.id),
            this.nav,
          ),
        ]),
    );
  }

  teacherConfig(): TeacherConfig {
    const { teacher, teacherAi, difficulty, heights } = this.rules;
    return {
      ...teacher,
      ...teacherAi,
      ...difficulty,
      aimError: 0,
      eyeHeight: heights.teacherEye,
      boardSpot: this.map.boardSpot,
      patrolRoute: this.map.patrolRoute,
      officeRoute: this.map.officeRoute,
    };
  }

  observeTeacher(): TeacherObservation {
    return observeAsTeacher(this.state, this.map, this.rules, this.lastEvents);
  }

  /** 全场 AI 卡住的次数，正常为 0 */
  get stuckCount(): number {
    return [...this.mates.values()].reduce((n, b) => n + b.stuckCount, this.teacher.stuckCount);
  }

  /** player 是发给当前操作对象的命令，其余队友由 AI 决定。 */
  step(player: Command): readonly SimEvent[] {
    const { state, map, rules } = this;
    const playsTeacher = state.controlled === TEACHER_ID;
    const commands = new Map([
      [TEACHER_ID, playsTeacher ? player : this.teacher.decide(this.observeTeacher(), STEP_SEC)],
    ]);
    for (const s of state.students) {
      if (s.id === state.controlled) commands.set(s.id, player);
      else {
        const bot = this.mates.get(s.id);
        if (bot) commands.set(s.id, bot.decide(observeAsPrankster(state, map, rules, s), STEP_SEC));
      }
    }
    this.lastEvents = step(state, map, rules, commands);
    return this.lastEvents;
  }
}
