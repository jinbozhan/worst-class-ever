import * as THREE from 'three';
import { headGeometry } from './head.ts';
import type { Look } from './looks.ts';
import { arc, ball, cube, limb, merge, rounded, type Triple } from './shapes.ts';

/** 部件顺序即骨骼序号 */
export const PARTS = [
  'torso',
  'head',
  'leftArm',
  'rightArm',
  'leftForearm',
  'rightForearm',
  'leftThigh',
  'rightThigh',
  'leftShin',
  'rightShin',
] as const;
export type Part = (typeof PARTS)[number];

const TORSO = { width: 0.36, height: 0.5, depth: 0.22 };
const UPPER_ARM = 0.24;
const FOREARM = 0.22;
const THIGH = 0.34;
const SHIN = 0.39;
const WHITE = 0xf2f2ee;
/** 关节小球的分段数，全班 28 人，能省则省 */
const JOINT = 6;

/** 各骨骼相对父骨骼的位置，单位米。左右以人物自己为准，正面朝 +z。 */
export const JOINT_AT: Record<Part, Triple> = {
  torso: [0, 0, 0],
  head: [0, TORSO.height, 0],
  leftArm: [0.205, 0.44, 0],
  rightArm: [-0.205, 0.44, 0],
  leftForearm: [0, -UPPER_ARM, 0],
  rightForearm: [0, -UPPER_ARM, 0],
  leftThigh: [0.09, 0, 0],
  rightThigh: [-0.09, 0, 0],
  leftShin: [0, -THIGH, 0],
  rightShin: [0, -THIGH, 0],
};
/** 手心在前臂骨骼里的位置 */
export const HAND_AT: Triple = [0, -FOREARM - 0.03, 0.03];

/** 整个人合成一个蒙皮网格，每人只需一次绘制。 */
export function personGeometry(look: Look): THREE.BufferGeometry {
  const shapes: Record<Part, () => THREE.BufferGeometry> = {
    torso: () => torso(look),
    head: () => headGeometry(look),
    leftArm: () => upperArm(look),
    rightArm: () => upperArm(look),
    leftForearm: () => forearm(look),
    rightForearm: () => forearm(look),
    leftThigh: () => thigh(look),
    rightThigh: () => thigh(look),
    leftShin: () => shin(look),
    rightShin: () => shin(look),
  };
  return merge(PARTS.map((part, bone) => bindTo(shapes[part](), bone)));
}

function torso({ top, suit }: Look): THREE.BufferGeometry {
  const { width, height, depth } = TORSO;
  const body = rounded([width, height, depth], [0, height / 2, 0], 0.07, top);
  if (suit) {
    return merge([
      body,
      cube([0.11, 0.22, 0.02], [0, 0.37, 0.105], WHITE),
      cube([0.04, 0.2, 0.02], [0, 0.36, 0.115], 0xb8323a),
    ]);
  }
  const collar = arc(0.075, 0.02, Math.PI * 2, 0, [0, 0, 0], WHITE)
    .rotateX(Math.PI / 2)
    .translate(0, height - 0.005, 0);
  return merge([body, cube([width + 0.005, 0.05, depth + 0.005], [0, 0.24, 0], WHITE), collar]);
}

function upperArm({ top }: Look): THREE.BufferGeometry {
  return merge([
    ball([0.06, 0.06, 0.06], [0, 0, 0], top, JOINT),
    limb(0.057, 0.05, UPPER_ARM, top),
    ball([0.05, 0.05, 0.05], [0, -UPPER_ARM, 0], top, JOINT),
  ]);
}

function forearm({ top, skin }: Look): THREE.BufferGeometry {
  const [x, y] = HAND_AT;
  return merge([
    limb(0.05, 0.044, FOREARM, top),
    ball([0.047, 0.055, 0.047], [x, y, 0], skin, JOINT),
  ]);
}

function thigh({ suit }: Look): THREE.BufferGeometry {
  const color = trousers(suit);
  return merge([
    ball([0.08, 0.08, 0.08], [0, 0, 0], color, JOINT),
    limb(0.079, 0.066, THIGH, color),
    ball([0.066, 0.066, 0.066], [0, -THIGH, 0], color, JOINT),
  ]);
}

function shin({ suit }: Look): THREE.BufferGeometry {
  const shoe = suit ? 0x1c1c1c : 0xe6e6e0;
  return merge([
    limb(0.065, 0.052, SHIN, trousers(suit)),
    ball([0.058, 0.045, 0.1], [0, -SHIN - 0.02, 0.035], shoe, JOINT),
  ]);
}

function trousers(suit: boolean): number {
  return suit ? 0x262b38 : 0x2f3a52;
}

/** 整块几何体只跟随一根骨骼。 */
function bindTo(geometry: THREE.BufferGeometry, bone: number): THREE.BufferGeometry {
  const count = geometry.getAttribute('position').count;
  const index = new Uint16Array(count * 4);
  const weight = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    index[i * 4] = bone;
    weight[i * 4] = 1;
  }
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
  return geometry;
}
