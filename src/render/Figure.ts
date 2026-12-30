import * as THREE from 'three';
import type { Pose } from '../core/observation.ts';
import type { FigureView } from '../view/project.ts';
import { jointsFor, type FigureAction, type Joints } from './joints.ts';
import type { Look } from './looks.ts';
import { HAND_AT, JOINT_AT, PARTS, personGeometry, type Part } from './person.ts';
import type { Triple } from './shapes.ts';

const SMOOTHING = 14;
const STRIDE_RATE = 4.5;
const FULL_SWING_SPEED = 1.6;
const SWING = 0.6;
const STARS = 3;
/** 一次移动超过这么远视为换位置，不播放走路动作 */
const TELEPORT = 1;

type Prop = NonNullable<FigureView['prop']>;

const PROPS: Record<Prop, { size: Triple; color: number }> = {
  cup: { size: [0.1, 0.15, 0.1], color: 0xffffff },
  chips: { size: [0.14, 0.17, 0.07], color: 0xffc21a },
  cola: { size: [0.08, 0.14, 0.08], color: 0xd3202c },
  burger: { size: [0.17, 0.1, 0.15], color: 0xe39a45 },
  note: { size: [0.14, 0.02, 0.11], color: 0xfdf6d8 },
  phone: { size: [0.1, 0.03, 0.18], color: 0x8fd3ff },
};

/** 圆润小人：一个蒙皮网格，姿态由程序摆放并平滑过渡。局部坐标中 -z 为正面。 */
export class Figure {
  readonly root = new THREE.Group();
  private readonly tilt = new THREE.Group();
  private readonly hips = new THREE.Group();
  private readonly bones: Record<Part, THREE.Bone>;
  private readonly marker: THREE.Mesh;
  private readonly stars = new THREE.Group();
  private readonly props: Record<Prop, THREE.Mesh>;
  private readonly disposables: { dispose: () => void }[] = [];
  private readonly last = new THREE.Vector3();
  private joints: Joints | null = null;
  private stride = 0;
  private swing = 0;

  constructor(look: Look) {
    this.bones = buildSkeleton(this.hips);
    // 模型正面朝 +z
    this.hips.rotation.y = Math.PI;
    this.tilt.add(this.hips);
    this.root.add(this.tilt, this.skin(look));

    this.marker = this.box([0.1, 0.1, 0.1], 0x39d98a, [0, 0.52, 0]);
    this.stars.position.y = 0.48;
    for (let i = 0; i < STARS; i++) {
      const a = (i / STARS) * Math.PI * 2;
      const at: Triple = [Math.cos(a) * 0.25, 0, Math.sin(a) * 0.25];
      this.stars.add(this.box([0.07, 0.07, 0.07], 0xffe14d, at));
    }
    this.bones.head.add(this.marker, this.stars);
    const held = (p: Prop) => this.box(PROPS[p].size, PROPS[p].color, HAND_AT);
    this.props = {
      cup: held('cup'),
      chips: held('chips'),
      cola: held('cola'),
      burger: held('burger'),
      note: held('note'),
      phone: held('phone'),
    };
    this.bones.rightForearm.add(...Object.values(this.props));
    this.setExtras(false, null);
  }

  setExtras(marked: boolean, prop: FigureView['prop']): void {
    this.marker.visible = marked;
    for (const [name, mesh] of Object.entries(this.props)) mesh.visible = name === prop;
  }

  /** 须在 root 就位之后调用：走路动作由位移推算。 */
  animate(body: Pose['body'], action: FigureAction, timeSec: number, dt: number): void {
    this.root.visible = true;
    this.stars.visible = body === 'stunned';
    this.stars.rotation.y = timeSec * 5;
    this.advanceStride(dt);

    const target = jointsFor(body, action);
    const blend = this.joints ? 1 - Math.exp(-SMOOTHING * dt) : 1;
    const j = (this.joints ??= { ...target });
    for (const key of Object.keys(target) as (keyof Joints)[]) {
      j[key] += (target[key] - j[key]) * blend;
    }
    this.apply(j, action, timeSec);
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const d of this.disposables) d.dispose();
  }

  private advanceStride(dt: number): void {
    const moved = this.last.distanceTo(this.root.position);
    this.last.copy(this.root.position);
    if (dt <= 0 || moved > TELEPORT) return;
    this.stride += moved * STRIDE_RATE;
    const target = Math.min(1, moved / dt / FULL_SWING_SPEED) * SWING;
    this.swing += (target - this.swing) * (1 - Math.exp(-SMOOTHING * dt));
  }

  private apply(j: Joints, action: FigureAction, timeSec: number): void {
    const { tilt, hips, bones } = this;
    const step = Math.sin(this.stride) * this.swing;
    const lift = Math.cos(this.stride) * this.swing;
    const busy = action === 'handToMouth' || action === 'board' || action === 'write';
    const wave = busy ? Math.sin(timeSec * 14) * 0.09 : 0;
    tilt.rotation.set(j.pitch, 0, j.roll);
    tilt.position.set(0, j.lift, j.shift);
    hips.position.y = j.hip;
    bones.head.rotation.x = j.head;
    bones.leftArm.rotation.x = j.leftArm - step;
    bones.rightArm.rotation.x = j.rightArm + step;
    bones.leftForearm.rotation.x = j.leftElbow;
    bones.rightForearm.rotation.set(j.rightElbow + wave, 0, j.rightElbowIn);
    bones.leftThigh.rotation.x = j.thighs + step;
    bones.rightThigh.rotation.x = j.thighs - step;
    // 向前迈的那条腿屈膝
    bones.leftShin.rotation.x = j.knees + Math.max(0, -lift);
    bones.rightShin.rotation.x = j.knees + Math.max(0, lift);
  }

  private skin(look: Look): THREE.SkinnedMesh {
    const geometry = personGeometry(look);
    const material = new THREE.MeshLambertMaterial({ vertexColors: true });
    const mesh = new THREE.SkinnedMesh(geometry, material);
    // 各部件的顶点本就在自己骨骼的坐标系里，绑定矩阵为单位阵
    const skeleton = new THREE.Skeleton(
      PARTS.map((p) => this.bones[p]),
      PARTS.map(() => new THREE.Matrix4()),
    );
    mesh.bind(skeleton, new THREE.Matrix4());
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.6);
    mesh.castShadow = mesh.receiveShadow = true;
    this.disposables.push(geometry, material, skeleton);
    return mesh;
  }

  private box(size: Triple, color: number, at: Triple) {
    const geometry = new THREE.BoxGeometry(...size);
    const material = new THREE.MeshLambertMaterial({ color });
    this.disposables.push(geometry, material);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...at);
    return mesh;
  }
}

function buildSkeleton(hips: THREE.Object3D): Record<Part, THREE.Bone> {
  const bone = (part: Part, parent: THREE.Object3D) => {
    const b = new THREE.Bone();
    b.position.set(...JOINT_AT[part]);
    parent.add(b);
    return b;
  };
  const torso = bone('torso', hips);
  const leftArm = bone('leftArm', torso);
  const rightArm = bone('rightArm', torso);
  const leftThigh = bone('leftThigh', hips);
  const rightThigh = bone('rightThigh', hips);
  return {
    torso,
    head: bone('head', torso),
    leftArm,
    rightArm,
    leftForearm: bone('leftForearm', leftArm),
    rightForearm: bone('rightForearm', rightArm),
    leftThigh,
    rightThigh,
    leftShin: bone('leftShin', leftThigh),
    rightShin: bone('rightShin', rightThigh),
  };
}
