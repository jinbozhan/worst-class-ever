/** 老师 AI 的全部参数，由外部规则传入。 */
export interface TeacherConfig {
  lectureSec: number;
  patrolSec: readonly [number, number];
  boardSec: readonly [number, number];
  boardDueSec: number;
  lowStamina: number;
  feintAfterSec: number;
  feintLookSec: number;
  feintProb: number;
  reactionSec: number;
  investigateLookSec: number;
  investigateMaxSec: number;
  stareAt: number;
  chaseAt: number;
  ignoreBelow: number;
  interruptBoardAt: number;
  loseSightSec: number;
  throwRange: number;
  /** 瞄准误差（弧度）；AI 老师为 0 */
  aimError: number;
  arrestRange: number;
  walkSpeed: number;
  sprintSpeed: number;
  eyeHeight: number;
  boardSpot: { x: number; z: number };
  officeProb: number;
  officeRoute: readonly { x: number; z: number }[];
  patrolRoute: readonly { x: number; z: number }[];
}
