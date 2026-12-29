import * as THREE from 'three';
import type { Pose } from '../core/observation.ts';
import type { FigureView } from '../view/project.ts';
import { PARTS } from './figureAssets.ts';
import { jointsFor, type FigureAction, type Joints } from './joints.ts';

/** 模型单位 → 米 */
const SCALE = 0.593;
const SMOOTHING = 14;
const STRIDE_RATE = 4.5;
const FULL_SWING_SPEED = 1.6;
const SWING = 0.65;
const STARS = 3;
/** 一次移动超过这么远视为换位置，不播放走路动作 */
const TELEPORT = 1;

type Part = (typeof PARTS)[number];
type Prop = NonNullable<FigureView['prop']>;

const PART_AT: Record<Part, [number, number, number]> = {
  torso: [0, -0.3, 0],
  head: [0, 1.2, 0],
  'arm-left': [0.4, 1.1, -0.1],
  'arm-right': [-0.4, 1.1, -0.1],
  'leg-left': [0.2, 0, 0],
  'leg-right': [-0.2, 0, 0],
};
const PROPS: Record<Prop, { size: [number, number, number]; color: number }> = {
  cup: { size: [0.2, 0.28, 0.2], color: 0xffffff },
  snack: { size: [0.3, 0.16, 0.2], color: 0xff8c1a },
  note: { size: [0.24, 0.03, 0.18], color: 0xfdf6d8 },
  phone: { size: [0.18, 0.05, 0.32], color: 0x8fd3ff },
};

/** 方块人：一个蒙皮网格，姿态由程序摆放并平滑过渡。局部坐标中 -z 为正面。 */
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

  constructor(geometry: THREE.BufferGeometry, map: THREE.Texture) {
    const bone = (part: Part) => {
      const b = new THREE.Bone();
      b.position.set(...PART_AT[part]);
      return b;
    };
    this.bones = {
      torso: bone('torso'),
      head: bone('head'),
      'arm-left': bone('arm-left'),
      'arm-right': bone('arm-right'),
      'leg-left': bone('leg-left'),
      'leg-right': bone('leg-right'),
    };
    const { torso, head, ...rest } = this.bones;
    torso.add(head, rest['arm-left'], rest['arm-right']);
    this.hips.add(torso, rest['leg-left'], rest['leg-right']);
    // 模型正面朝 +z
    const model = new THREE.Group();
    model.scale.setScalar(SCALE);
    model.rotation.y = Math.PI;
    model.add(this.hips);
    this.tilt.add(model);
    this.root.add(this.tilt, this.skin(geometry, map));

    this.marker = this.box([0.2, 0.2, 0.2], 0x39d98a, [0, 0.95, 0]);
    this.stars.position.y = 0.85;
    for (let i = 0; i < STARS; i++) {
      const a = (i / STARS) * Math.PI * 2;
      this.stars.add(
        this.box([0.13, 0.13, 0.13], 0xffe14d, [Math.cos(a) * 0.5, 0, Math.sin(a) * 0.5]),
      );
    }
    head.add(this.marker, this.stars);
    const held = (p: Prop) => this.box(PROPS[p].size, PROPS[p].color, [-0.2, -1.05, 0]);
    this.props = {
      cup: held('cup'),
      snack: held('snack'),
      note: held('note'),
      phone: held('phone'),
    };
    this.bones['arm-right'].add(...Object.values(this.props));
    this.setExtras(false, null);
  }

  setExtras(marked: boolean, prop: FigureView['prop']): void {
    this.marker.visible = marked;
    for (const [name, mesh] of Object.entries(this.props)) mesh.visible = name === prop;
  }

  /** 须在 root 就位之后调用：走路动作由位移推算。 */
  animate(body: Pose['body'], action: FigureAction, timeSec: number, dt: number): void {
    this.root.visible = body !== 'expelled';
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
    const busy = action === 'handToMouth' || action === 'board' || action === 'write';
    const wave = busy ? Math.sin(timeSec * 14) * 0.09 : 0;
    tilt.rotation.set(j.pitch, 0, j.roll);
    tilt.position.set(0, j.lift, j.shift);
    hips.position.y = j.hip / SCALE;
    bones.head.rotation.x = j.head;
    bones['arm-left'].rotation.x = j.leftArm - step;
    bones['arm-right'].rotation.set(j.rightArm + wave + step, 0, j.rightArmIn);
    bones['leg-left'].rotation.x = j.legs + step;
    bones['leg-right'].rotation.x = j.legs - step;
    bones['leg-left'].scale.y = bones['leg-right'].scale.y = j.legLength;
  }

  private skin(geometry: THREE.BufferGeometry, map: THREE.Texture): THREE.SkinnedMesh {
    const material = new THREE.MeshLambertMaterial({ map });
    const mesh = new THREE.SkinnedMesh(geometry, material);
    // 各部件的顶点本就在自己骨骼的坐标系里，绑定矩阵为单位阵
    const skeleton = new THREE.Skeleton(
      PARTS.map((p) => this.bones[p]),
      PARTS.map(() => new THREE.Matrix4()),
    );
    mesh.bind(skeleton, new THREE.Matrix4());
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.6);
    mesh.castShadow = mesh.receiveShadow = true;
    this.disposables.push(material, skeleton);
    return mesh;
  }

  private box(size: [number, number, number], color: number, at: [number, number, number]) {
    const geometry = new THREE.BoxGeometry(...size);
    const material = new THREE.MeshLambertMaterial({ color });
    this.disposables.push(geometry, material);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...at);
    return mesh;
  }
}
