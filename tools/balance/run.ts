/** 用法：pnpm balance [局数] [难度] [目标分] [策略,策略]。每种策略一个线程；目标分设得很大可测出满时长得分。 */
import { availableParallelism } from 'node:os';
import { isMainThread, Worker, workerData } from 'node:worker_threads';
import { simulate } from '../../src/match/simulate.ts';
import type { Difficulty } from '../../src/sim/rules.ts';

const [gamesArg = '100', difficulty = 'homeroom', target, only] = process.argv.slice(2);
const games = Number(gamesArg);
const POLICIES = ['idle', 'reckless', 'cautious', 'skilled', 'greedy'] as const;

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
  const runs = Array.from({ length: games }, (_, seed) =>
    simulate(
      {
        seed,
        difficulty: difficulty as Difficulty,
        ...(target && { targetScore: Number(target) }),
      },
      policy,
    ),
  );
  const count = (type: string) =>
    runs.reduce((n, r) => n + r.events.filter((e) => e.type === type).length, 0) / games;
  const scores = runs.map((r) => r.match.state.score).sort((a, b) => a - b);
  const at = (q: number) => scores[Math.min(games - 1, Math.floor(q * games))];
  const wins = runs.filter((r) => r.match.state.outcome?.winner === 'prankster').length;
  console.log(
    [
      policy.padEnd(9),
      `win ${((100 * wins) / games).toFixed(0)}%`,
      `score p5/20/30/40/50/95 ${[0.05, 0.2, 0.3, 0.4, 0.5, 0.95].map(at).join('/')}`,
      `sec ${(runs.reduce((n, r) => n + r.commands.length, 0) / games / 60).toFixed(0)}`,
      `arrested ${count('arrested').toFixed(2)}`,
      `escaped ${count('escaped').toFixed(2)}`,
      `expelled ${count('expelled').toFixed(2)}`,
      `rescued ${count('rescued').toFixed(2)}`,
      `misjudged ${count('misjudged').toFixed(2)}`,
      `chalk ${count('chalkThrown').toFixed(1)}`,
      `stuck ${runs.reduce((n, r) => n + r.match.stuckCount, 0)}`,
      `${((performance.now() - startedAt) / games).toFixed(0)} ms/game`,
    ].join('  '),
  );
}
