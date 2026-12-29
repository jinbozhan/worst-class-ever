/** 角色在一个仿真步内的全部操作。玩家与 AI 使用同一种命令。 */
export interface Command {
  /** 右为正，长度与 moveZ 合计不超过 1 */
  moveX: number;
  /** 前为正 */
  moveZ: number;
  yaw: number;
  pitch: number;
  /** Held 位集：按住期间持续有效 */
  held: number;
  /** Pressed 位集：只在按下的那一步有效 */
  pressed: number;
}

export const Held = {
  interact: 1,
  peek: 2,
  note: 4,
  sprint: 8,
  write: 16,
  passNote: 32,
} as const;

export const Pressed = {
  crawl: 1,
  sit: 2,
  throwChalk: 4,
  arrest: 8,
  switchMate: 16,
  throwPlane: 32,
  throwSmoke: 64,
  throwFlash: 128,
  throwEraser: 256,
  rollCall: 512,
  radar: 1024,
  useSpray: 2048,
  throwDart: 4096,
  usePliers: 8192,
} as const;

export function idleCommand(yaw = 0): Command {
  return { moveX: 0, moveZ: 0, yaw, pitch: 0, held: 0, pressed: 0 };
}

export function has(bits: number, flag: number): boolean {
  return (bits & flag) !== 0;
}
