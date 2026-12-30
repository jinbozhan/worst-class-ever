import type { StudentBotConfig } from './StudentBot.ts';

const BODY = { walkSpeed: 2.8, crawlSpeed: 1.4 };

/** AI 队友：会反应慢、会走神、得手后歇口气，既不完美也不拖累。 */
export const MATE: StudentBotConfig = {
  ...BODY,
  reactionSec: [0.3, 0.9],
  stopAt: 60,
  keepAway: 2.5,
  brazen: false,
  slipPerSec: 0.15,
  slipSec: [1.5, 3.5],
  restSec: 60,
  hideAfterSec: 8,
  alwaysNotes: false,
  errands: false,
};

/** 玩家当老师时的对手：会离座跑腿，也更勤快，因为没有真人带队。 */
export const RIVAL: StudentBotConfig = { ...MATE, restSec: 58, errands: true };

const FOCUSED = {
  ...BODY,
  brazen: false,
  slipPerSec: 0,
  slipSec: [0, 0],
  restSec: 0,
  hideAfterSec: 5,
  alwaysNotes: true,
  errands: false,
} as const;

export const CAUTIOUS: StudentBotConfig = {
  ...FOCUSED,
  reactionSec: [0.4, 1.2],
  stopAt: 20,
  keepAway: 5,
};

export const SKILLED: StudentBotConfig = {
  ...FOCUSED,
  reactionSec: [0.25, 0.8],
  stopAt: 50,
  keepAway: 3,
};

export const GREEDY: StudentBotConfig = { ...SKILLED, stopAt: 60, keepAway: 2, brazen: true };
