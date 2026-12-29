import type { Pose } from '../core/observation.ts';

/** 一个姿态的全部关节值。角度为弧度，长度为米；手臂和头的 x 负值为向前上方抬。 */
export interface Joints {
  pitch: number;
  roll: number;
  lift: number;
  shift: number;
  hip: number;
  legLength: number;
  legs: number;
  head: number;
  leftArm: number;
  rightArm: number;
  rightArmIn: number;
}

export type FigureAction = Pose['action'] | 'board';

const STANDING: Joints = {
  pitch: 0,
  roll: 0,
  lift: 0,
  shift: 0,
  hip: 0.8,
  legLength: 1.35,
  legs: 0,
  head: 0,
  leftArm: 0,
  rightArm: 0,
  rightArmIn: 0,
};

const SEATED: Partial<Joints> = {
  hip: 0.5,
  legLength: 0.8,
  legs: -Math.PI / 2,
  leftArm: -0.75,
  rightArm: -0.75,
};

const BODIES: Record<Pose['body'], Partial<Joints>> = {
  seated: SEATED,
  standing: {},
  called: {},
  crawling: {
    pitch: -Math.PI / 2,
    lift: 0.2,
    shift: 1,
    head: -1.1,
    leftArm: -2.7,
    rightArm: -2.7,
  },
  stunned: { roll: 0.35, head: 0.5 },
  escorted: { leftArm: -2.9, rightArm: -2.9 },
  detained: { head: 0.45 },
  expelled: {},
};

const PEEKING: Partial<Joints> = { hip: 0.39, legLength: 0.65, leftArm: -0.9, rightArm: -0.9 };

export function jointsFor(body: Pose['body'], action: FigureAction): Joints {
  const joints = { ...STANDING, ...(action === 'peek' ? PEEKING : BODIES[body]) };
  switch (action) {
    case 'handToMouth':
      return { ...joints, rightArm: -2.1, rightArmIn: 0.45 };
    case 'board':
      return { ...joints, rightArm: -2.2 };
    case 'write':
      return { ...joints, head: 0.45, rightArm: -1 };
    case 'lookDown':
      return { ...joints, head: joints.head + 0.5, leftArm: -1.1, rightArm: -1.1 };
    case 'raiseHand':
      return { ...joints, rightArm: -Math.PI };
    case 'whisper':
      return { ...joints, roll: 0.25 };
    case 'bend':
      return { ...joints, pitch: -0.5, roll: -0.35 };
    default:
      return joints;
  }
}
