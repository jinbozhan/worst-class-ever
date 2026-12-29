// 初始数值取自 charlesnty612/worst-class-ever（MIT），改动见任务设计文档。
export type Difficulty = 'intern' | 'homeroom' | 'dean';

export const STEP_SEC = 1 / 60;

const BASE = {
  match: { durationSec: 240, targetScore: 9800 },
  bodies: {
    stand: { radius: 0.28, height: 1.6 },
    crawl: { radius: 0.18, height: 0.5 },
  },
  /** 相对脚底的高度 */
  heights: {
    teacherEye: 1.65,
    standEye: 1.55,
    standTorso: 1,
    seatedHead: 1.2,
    seatedHand: 0.85,
    /** 须高于桌上书堆（1.05），否则讲台上看不到偷吃 */
    handToMouth: 1.1,
    crawlHead: 0.5,
    crawlBody: 0.36,
    lookDownHead: 0.45,
    /** 探头时眼睛要越过书堆，头也因此露出来 */
    peekEye: 1.1,
    peekHead: 1.15,
  },
  student: { standSpeed: 2.8, crawlSpeed: 1.4, sitRange: 0.8, chalkStunSec: 2.5 },
  tasks: {
    snack: { sec: 4, score: 120, soundEverySec: 1, loudness: 60, radius: 5.5 },
    phone: { sec: 6, score: 160, soundEverySec: 2, loudness: 45, radius: 3.5 },
  },
  teacher: {
    walkSpeed: 2.4,
    sprintSpeed: 4.2,
    maxStamina: 100,
    sprintCostPerSec: 12,
    writeRegenPerSec: 28,
    arrestRange: 1.2,
    arrestReward: 30,
    arrestBoostSec: 2,
    arrestBoostMult: 1.25,
    misjudgeCost: 45,
    misjudgeStunSec: 1.5,
    chalk: { cost: 18, speed: 22, range: 14, cooldownSec: 0.6, hitRadius: 0.15 },
  },
  detention: {
    sec: 30,
    maxCaught: 3,
    escapeHoldSec: 3,
    /** 老师连续写满这么久，开溜窗口才打开 */
    escapeAfterWritingSec: 1,
    escapePenalty: 80,
    escapeSound: { loudness: 70, radius: 6 },
    arriveRange: 0.6,
    /** 有自由队友时，记笔记装反省可放慢倒计时 */
    repentRate: 0.8,
    rescueHoldSec: 1,
    rescueRange: 1.3,
    /** 剩余的人（至少 2 名）全在罚站，持续这么久则老师获胜 */
    allCaughtSec: 3,
  },
  music: { lastSec: 80, playerMult: 1.5 },
  items: {
    gravity: 9.8,
    stock: { plane: 3, smoke: 2, flash: 1 },
    speed: { plane: 11, smoke: 10, flash: 12 },
    planeSound: { loudness: 75, radius: 7 },
    smoke: { radius: 2.2, sec: 6 },
    flash: { radius: 6, blindSec: 3 },
  },
  /** 普通同学的无辜动作。喝水须短到单次不会引发追捕 */
  fidget: {
    everySec: [15, 35] as readonly [number, number],
    sec: { drink: 1, raiseHand: 3, bend: 2, whisper: 2 },
  },
  suspicion: {
    max: 100,
    handToMouthPerSec: 90,
    standingPerSec: 80,
    crawlingPerSec: 60,
    decayPerSec: 12,
    noteDecayMult: 2,
    /** 距离上限（米）与对应系数，由近到远 */
    falloff: [
      { within: 5, factor: 1 },
      { within: 9, factor: 0.6 },
      { within: 13, factor: 0.3 },
    ],
    everySteps: 6,
  },
  teacherAi: {
    lectureSec: 4,
    patrolSec: [4, 10] as readonly [number, number],
    boardSec: [5, 7] as readonly [number, number],
    boardDueSec: 14,
    lowStamina: 25,
    feintAfterSec: 2,
    feintLookSec: 1.2,
    investigateLookSec: 2.5,
    investigateMaxSec: 8,
    stareAt: 60,
    chaseAt: 100,
    ignoreBelow: 30,
    interruptBoardAt: 70,
    loseSightSec: 4,
    throwRange: 12,
  },
};

const DIFFICULTY = {
  intern: { fovDeg: 85, reactionSec: 0.8, feintProb: 0, hearingMult: 1 },
  homeroom: { fovDeg: 105, reactionSec: 0.35, feintProb: 0.25, hearingMult: 1 },
  dean: { fovDeg: 120, reactionSec: 0.15, feintProb: 0.45, hearingMult: 1.3 },
};

export type Rules = typeof BASE & { difficulty: (typeof DIFFICULTY)[Difficulty] };

export function createRules(
  difficulty: Difficulty,
  match: Partial<(typeof BASE)['match']> = {},
): Rules {
  return { ...BASE, match: { ...BASE.match, ...match }, difficulty: DIFFICULTY[difficulty] };
}
