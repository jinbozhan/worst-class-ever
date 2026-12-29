import type { Pose } from '../core/observation.ts';

/** 一个姿态的全部关节值。角度为弧度，长度为米；四肢的负值为向前抬，膝盖正值为弯曲。 */
export interface Joints {
  pitch: number;
  roll: number;
  lift: number;
  shift: number;
  hip: number;
  thighs: number;
  knees: number;
  head: number;
  leftArm: number;
  leftElbow: number;
  rightArm: number;
  rightElbow: number;
  /** 右前臂向身体中间收 */
  rightElbowIn: number;
}

export type FigureAction = Pose['action'] | 'board';

const STANDING: Joints = {
  pitch: 0,
  roll: 0,
  lift: 0,
  shift: 0,
  hip: 0.8,
  thighs: 0,
  knees: 0,
  head: 0,
  leftArm: 0,
  leftElbow: -0.2,
  rightArm: 0,
  rightElbow: -0.2,
  rightElbowIn: 0,
};

const ON_DESK = { leftArm: -0.6, leftElbow: -1.1, rightArm: -0.6, rightElbow: -1.1 };

const BODIES: Record<Pose['body'], Partial<Joints>> = {
  // 小腿略向后收，脚才不会穿出课桌前挡板
  seated: { hip: 0.5, thighs: -Math.PI / 2, knees: 1.85, ...ON_DESK },
  standing: {},
  called: {},
  crawling: {
    pitch: -Math.PI / 2,
    lift: 0.15,
    shift: 0.8,
    head: -1.1,
    leftArm: -2.7,
    rightArm: -2.7,
  },
  stunned: { roll: 0.35, head: 0.5 },
  escorted: { leftArm: -2.5, leftElbow: -0.7, rightArm: -2.5, rightElbow: -0.7 },
  detained: { head: 0.45 },
  expelled: {},
};

const PEEKING: Partial<Joints> = { hip: 0.39, thighs: -1.6, knees: 2.2, ...ON_DESK };

export function jointsFor(body: Pose['body'], action: FigureAction): Joints {
  const joints = { ...STANDING, ...(action === 'peek' ? PEEKING : BODIES[body]) };
  switch (action) {
    case 'handToMouth':
      return { ...joints, rightArm: -1.25, rightElbow: -1.7, rightElbowIn: 0.7 };
    case 'board':
      return { ...joints, rightArm: -1.9, rightElbow: -0.6 };
    case 'write':
      return { ...joints, head: 0.45 };
    case 'lookDown': {
      const head = joints.head + 0.5;
      // 趴着时手机举在脸前，手臂维持前伸
      if (body === 'crawling') return { ...joints, head };
      return { ...joints, head, leftArm: -0.3, rightArm: -0.3, leftElbow: -1.3, rightElbow: -1.3 };
    }
    case 'raiseHand':
      return { ...joints, rightArm: -Math.PI, rightElbow: 0 };
    case 'whisper':
      return { ...joints, roll: 0.25 };
    case 'bend':
      return { ...joints, pitch: -0.5, roll: -0.35 };
    default:
      return joints;
  }
}
