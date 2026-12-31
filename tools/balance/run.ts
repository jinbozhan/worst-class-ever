/** 用法：pnpm balance [局数] [难度] [目标分] [策略,策略]。每种策略一个线程；目标分设得很大可测出满时长得分。 */
import { availableParallelism } from 'node:os';
import { isMainThread, Worker, workerData } from 'node:worker_threads';
import { simulate } from '../../src/match/simulate.ts';
import { SNACKS } from '../../src/sim/systems/desk.ts';
import type { Difficulty } from '../../src/sim/rules.ts';

const [gamesArg = '100', difficulty = 'homeroom', target, only] = process.argv.slice(2);
const games = Number(gamesArg);
const POLICIES = [
  'idle',
  'reckless',
  'cautious',
  'skilled',
  'greedy',
  'idleTeacher',
  'humanTeacher',
] as const;

if (isMainThread) {
  const queue = POLICIES.filter((p) => !only || only.split(',').includes(p));
  const next = () => {
    const policy = queue.shift();
    if (!policy) return;
    new Worker(new URL(import.meta.url), {
      workerData: policy,
      argv: process.argv.slice(2),
    }).on('exit', next);
  };
  for (let i = 0; i < availableParallelism(); i++) next();
} else {
  report(workerData as (typeof POLICIES)[number]);
}

function report(policy: (typeof POLICIES)[number]): void {
  const startedAt = performance.now();
  // 每局只留统计数字：保留整局的命令和事件会占用上 GB 内存
  const events = new Map<string, number>();
  const scores: number[] = [];
  let wins = 0;
  let steps = 0;
  let stuck = 0;
  /** 玩家每次被抓后等了多久才获救 */
  const waits: number[] = [];
  const eaten = { chips: 0, cola: 0, burger: 0 };
  for (let seed = 0; seed < games; seed++) {
    const run = simulate(
      {
        seed,
        difficulty: difficulty as Difficulty,
        ...(target && { targetScore: Number(target) }),
      },
      policy,
    );
    for (const e of run.events) events.set(e.type, (events.get(e.type) ?? 0) + 1);
    scores.push(run.match.state.score);
    wins += Number(run.match.state.outcome?.winner === 'prankster');
    steps += run.commands.length;
    stuck += run.match.stuckCount;
    waits.push(...run.waits);
    for (const id of SNACKS) eaten[id] += run.match.state.tasksDone[id];
  }
  scores.sort((x, y) => x - y);
  const count = (type: string) => (events.get(type) ?? 0) / games;
  const at = (q: number) => scores[Math.min(games - 1, Math.floor(q * games))];
  console.log(
    [
      policy.padEnd(12),
      `students win ${((100 * wins) / games).toFixed(0)}%`,
      `score p5/20/30/40/50/95 ${[0.05, 0.2, 0.3, 0.4, 0.5, 0.95].map(at).join('/')}`,
      `sec ${(steps / games / 60).toFixed(0)}`,
      `arrested ${count('arrested').toFixed(2)}`,
      `rescued ${count('rescued').toFixed(2)}`,
      `player waits avg/max ${mean(waits).toFixed(0)}/${Math.max(0, ...waits).toFixed(0)}s`,
      `eaten ${SNACKS.map((id) => `${id} ${(eaten[id] / games).toFixed(1)}`).join(' ')}`,
      `items used ${count('itemUsed').toFixed(1)} smoke ${count('smoked').toFixed(2)} dart ${count('darted').toFixed(2)} slip ${count('slipped').toFixed(2)}`,
      `misjudged ${count('misjudged').toFixed(2)}`,
      `chalk ${count('chalkThrown').toFixed(1)}`,
      `stuck ${stuck}`,
      `${((performance.now() - startedAt) / games).toFixed(0)} ms/game`,
    ].join('  '),
  );
}

function mean(list: readonly number[]): number {
  return list.reduce((sum, x) => sum + x, 0) / Math.max(1, list.length);
}
