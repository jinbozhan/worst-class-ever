import { TeacherBot } from '../bots/teacher/TeacherBot.ts';
import type { Command } from '../core/command.ts';
import { NavGrid } from '../core/nav.ts';
import { deriveRng } from '../core/rng.ts';
import type { SimEvent } from '../sim/context.ts';
import { CELL, createClassroom, NAV_BOUNDS, type GameMap } from '../sim/map/classroom.ts';
import { observeAsTeacher } from '../sim/observe.ts';
import { createRules, STEP_SEC, type Difficulty, type Rules } from '../sim/rules.ts';
import { createState, PLAYER_ID, TEACHER_ID, type GameState } from '../sim/state.ts';
import { step } from '../sim/step.ts';

export interface MatchConfig {
  seed: number;
  difficulty: Difficulty;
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
  readonly config: MatchConfig;
  private lastEvents: readonly SimEvent[] = [];

  constructor(config: MatchConfig) {
    this.config = config;
    const { durationSec, targetScore } = config;
    this.rules = createRules(config.difficulty, {
      ...(durationSec !== undefined && { durationSec }),
      ...(targetScore !== undefined && { targetScore }),
    });
    this.map = createClassroom();
    this.nav = new NavGrid(NAV_BOUNDS, CELL, this.map.boxes, this.rules.bodies);
    this.state = createState(this.map, this.rules);
    const { teacher, teacherAi, difficulty, heights } = this.rules;
    this.teacher = new TeacherBot(
      {
        ...teacher,
        ...teacherAi,
        ...difficulty,
        eyeHeight: heights.teacherEye,
        boardSpot: this.map.boardSpot,
        patrolRoute: this.map.patrolRoute,
      },
      deriveRng(config.seed, 'teacher'),
      this.nav,
    );
  }

  step(player: Command): readonly SimEvent[] {
    const seen = observeAsTeacher(this.state, this.map, this.rules, this.lastEvents);
    this.lastEvents = step(
      this.state,
      this.map,
      this.rules,
      new Map([
        [TEACHER_ID, this.teacher.decide(seen, STEP_SEC)],
        [PLAYER_ID, player],
      ]),
    );
    return this.lastEvents;
  }
}
