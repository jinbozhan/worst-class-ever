// 初始数值取自 charlesnty612/worst-class-ever（MIT），改动见任务设计文档。
/** 玩家扮演的一方 */
export type Side = 'prankster' | 'teacher';
export type Difficulty = 'intern' | 'homeroom' | 'dean';

export const STEP_SEC = 1 / 60;

const TASKS = {
  chips: { sec: 1.6, score: 2, soundEverySec: 1, loudness: 75, radius: 5.5 },
  cola: { sec: 2.4, score: 3, soundEverySec: 1, loudness: 60, radius: 5 },
  burger: { sec: 4, score: 6, soundEverySec: 1, loudness: 45, radius: 3.5 },
  /** 分数随泡泡变大越涨越快；吹满会爆，响声见 gum.pop */
  gum: { sec: 5, score: 20, soundEverySec: 1, loudness: 30, radius: 2.5 },
  phone: { sec: 5, score: 4, soundEverySec: 2, loudness: 45, radius: 3.5 },
  note: { sec: 2, score: 5, soundEverySec: 2, loudness: 45, radius: 4 },
  graffiti: { sec: 4, score: 10, soundEverySec: 1, loudness: 60, radius: 5 },
  confiscated: { sec: 5, score: 25, soundEverySec: 1, loudness: 45, radius: 3.5 },
};

const BASE = {
  match: { durationSec: 300, targetScore: 125 },
  pranksters: 5,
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
    handToMouth: 1.1,
    crawlHead: 0.5,
    crawlBody: 0.36,
    lookDownHead: 0.45,
    /** 探头时眼睛要越过桌面，头也因此露出来 */
    peekEye: 1.1,
    peekHead: 1.15,
  },
  student: { standSpeed: 2.8, crawlSpeed: 1.4, sitRange: 0.8, chalkStunSec: 2.5 },
  tasks: TASKS,
  /** 全队每局的次数上限，未列出的不限 */
  taskLimit: { note: 3, graffiti: 2, confiscated: 1 } as Partial<
    Record<keyof typeof TASKS, number>
  >,
  note: { mateDistance: 1.5, cooldownSec: 8 },
  spotRange: { graffiti: 1, confiscated: 1.2 },
  /** 相对座位的位置：-z 朝黑板，+x 为右手边 */
  desk: {
    slotAt: {
      chips: { x: 0.55, y: 0.7, z: -0.5 },
      cola: { x: 0.55, y: 0.7, z: -0.3 },
      burger: { x: 0.55, y: 0.7, z: -0.1 },
      item: { x: 0.42, y: 0.74, z: -0.19 },
    },
    /** 准星偏离多少弧度以内算对准 */
    aimTolerance: 0.2,
    /** 立起的书：近处的老师能从上方看进来 */
    book: { halfWidth: 0.28, nearZ: -0.36, farZ: -0.42, bottom: 0.75, top: 1.25 },
  },
  /** 只有玩家扮演的学生能抽到 */
  items: {
    /** 每次开抽屉出现的概率，其余只有零食 */
    gumProb: 0.3,
    dropProb: 0.35,
    /** 使用时被老师看见所加的怀疑 */
    seenSuspicion: 40,
    gravity: 9.8,
    speed: { smoke: 10, dart: 20, banana: 8 },
    smoke: { radius: 2.2, sec: 6 },
    dart: { stunSec: 4 },
    banana: { radius: 0.45, sec: 30, stunSec: 2.5 },
  },
  gum: {
    /** 吹了不到这么久就松手，不算用掉 */
    minSec: 0.4,
    pop: { loudness: 80, radius: 9 },
  },
  door: { range: 1.2, closeSec: 2, sound: { loudness: 35, radius: 4 } },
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
    /** 玩家当老师时的板书义务：每 everySec 内须连续写满 holdSec */
    boardDuty: { everySec: 35, holdSec: 4, penalty: 25 },
  },
  detention: {
    arriveRange: 0.6,
    rescueHoldSec: 1,
    rescueRange: 1.3,
    /** 捣蛋学生全在罚站，持续这么久则老师获胜 */
    allCaughtSec: 3,
  },
  /** 所有 AI 学生的无辜动作。须短到书立着时做一次也不会引发追捕 */
  fidget: {
    everySec: [15, 35] as readonly [number, number],
    noteProb: 0.7,
    /** 开局时、每做完一个动作后，把书立着的概率 */
    bookProb: 0.35,
    sec: { drink: 0.8, sip: 0.8, raiseHand: 3, bend: 2, whisper: 1.6, drawer: 1.6 },
  },
  suspicion: {
    max: 100,
    handToMouthPerSec: 90,
    /** 交头接耳、传纸条 */
    whisperPerSec: 45,
    drawerPerSec: 45,
    /** 立着的书只能让怀疑涨到 bookMax */
    bookPerSec: 10,
    bookMax: 20,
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
    officeProb: 0.35,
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

export type Rules = Omit<typeof BASE, 'match'> & {
  match: MatchRules;
  difficulty: (typeof DIFFICULTY)[Difficulty];
};

export interface MatchRules {
  durationSec: number;
  targetScore: number;
}

export function createRules(difficulty: Difficulty, match: Partial<MatchRules> = {}): Rules {
  return {
    ...BASE,
    match: { ...BASE.match, ...match },
    difficulty: DIFFICULTY[difficulty],
  };
}
