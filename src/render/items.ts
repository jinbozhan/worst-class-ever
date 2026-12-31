import * as THREE from 'three';
import type { ItemId, OfferId } from '../core/observation.ts';
import type { Vec3 } from '../core/vec.ts';
import type { WorldView } from '../view/project.ts';
import { ball, cube, limb, merge } from './shapes.ts';

const OUTLINE_SCALE = 1.14;
const SPIN = 9;
/** 玩家手里最多一件，场上同种道具很少超过这么多 */
const MAX_EACH = 6;
/** 泡泡在镜头前的位置，以及吹满时的半径；要留出视野看老师 */
const LIPS = new THREE.Vector3(0, -0.16, -0.3);
const BUBBLE_RADIUS = 0.13;
/** 在地上和空中放大，远处也看得见 */
const WORLD_SCALE = 1.8;

/** 抽屉里、飞行中和落地后的道具，以及烟雾。 */
export class ItemProps {
  readonly root = new THREE.Group();
  private readonly painted = new THREE.MeshLambertMaterial({ vertexColors: true });
  private readonly glow = new THREE.MeshBasicMaterial({ color: 0x5dff3b, side: THREE.BackSide });
  private readonly fog = new THREE.MeshLambertMaterial({
    color: 0xd8d8d8,
    transparent: true,
    opacity: 0.96,
    side: THREE.DoubleSide,
  });
  private readonly puff = new THREE.SphereGeometry(1, 20, 14);
  private readonly shapes: Record<OfferId, THREE.BufferGeometry> = {
    smoke: smokeCan(),
    dart: dart(),
    banana: bananaPeel(),
    gum: gumPack(),
  };
  private readonly film = new THREE.MeshPhongMaterial({
    color: 0xff7eb6,
    transparent: true,
    opacity: 0.8,
    shininess: 90,
  });
  private readonly bubble = new THREE.Mesh(this.puff, this.film);
  private readonly offered: Record<OfferId, { mesh: THREE.Mesh; outline: THREE.Mesh }>;
  private readonly loose: Record<ItemId, THREE.InstancedMesh>;
  private readonly clouds = new THREE.InstancedMesh(this.puff, this.fog, MAX_EACH);

  constructor() {
    const { smoke, dart, banana, gum } = this.shapes;
    this.offered = {
      smoke: this.offer(smoke),
      dart: this.offer(dart),
      banana: this.offer(banana),
      gum: this.offer(gum),
    };
    this.loose = {
      smoke: new THREE.InstancedMesh(smoke, this.painted, MAX_EACH),
      dart: new THREE.InstancedMesh(dart, this.painted, MAX_EACH),
      banana: new THREE.InstancedMesh(banana, this.painted, MAX_EACH),
    };
    this.bubble.visible = false;
    this.root.add(this.bubble);
    for (const mesh of [...Object.values(this.loose), this.clouds]) {
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.root.add(mesh);
    }
  }

  update(view: WorldView, camera: THREE.Camera, timeSec: number): void {
    const { drawer, thrown, peels, smokes, smokeRadius } = view;
    this.blow(drawer?.bubble ?? null, camera, timeSec);
    const item = drawer?.bubble == null ? drawer?.offer : null;
    for (const [id, { mesh, outline }] of Object.entries(this.offered)) {
      mesh.visible = item?.id === id;
      if (!item || !mesh.visible) continue;
      mesh.position.set(item.pos.x, item.pos.y, item.pos.z);
      outline.visible = item.aimed;
    }
    const flying = (id: ItemId) => thrown.filter((t) => t.kind === id).map((t) => t.pos);
    const spin = new THREE.Quaternion().setFromEuler(new THREE.Euler(timeSec * SPIN, 0, 0));
    const still = new THREE.Quaternion();
    place(this.loose.smoke, flying('smoke'), spin, WORLD_SCALE);
    place(this.loose.dart, flying('dart'), still, WORLD_SCALE);
    // 地上的不转，飞着的翻滚太快看不清，也不转
    place(this.loose.banana, [...flying('banana'), ...peels], still, WORLD_SCALE);
    place(this.clouds, smokes, still, smokeRadius);
  }

  dispose(): void {
    for (const g of [...Object.values(this.shapes), this.puff]) g.dispose();
    for (const m of [this.painted, this.glow, this.fog, this.film]) m.dispose();
    for (const mesh of [...Object.values(this.loose), this.clouds]) mesh.dispose();
  }

  /** 快爆时越抖越厉害，提醒玩家松手。 */
  private blow(size: number | null, camera: THREE.Camera, timeSec: number): void {
    this.bubble.visible = size !== null;
    if (size === null) return;
    const shake = 1 + Math.sin(timeSec * 40) * 0.04 * Math.max(0, size - 0.6) * 2.5;
    const radius = (0.015 + BUBBLE_RADIUS * size) * shake;
    camera.updateMatrixWorld();
    this.bubble.scale.setScalar(radius);
    this.bubble.position.copy(LIPS).applyMatrix4(camera.matrixWorld);
  }

  private offer(geometry: THREE.BufferGeometry) {
    const mesh = new THREE.Mesh(geometry, this.painted);
    const outline = new THREE.Mesh(geometry, this.glow);
    outline.scale.setScalar(OUTLINE_SCALE);
    mesh.add(outline);
    mesh.visible = false;
    this.root.add(mesh);
    return { mesh, outline };
  }
}

function place(
  mesh: THREE.InstancedMesh,
  at: readonly Vec3[],
  turn: THREE.Quaternion,
  scale: number,
): void {
  const size = new THREE.Vector3().setScalar(scale);
  const m = new THREE.Matrix4();
  mesh.count = Math.min(MAX_EACH, at.length);
  at.slice(0, MAX_EACH).forEach((p, i) => {
    mesh.setMatrixAt(i, m.compose(new THREE.Vector3(p.x, p.y, p.z), turn, size));
  });
  mesh.instanceMatrix.needsUpdate = true;
}

function smokeCan(): THREE.BufferGeometry {
  return merge([
    limb(0.03, 0.03, 0.1, 0x5a6670).translate(0, 0.05, 0),
    limb(0.031, 0.031, 0.025, 0xff8a3d).translate(0, 0.02, 0),
    ball([0.03, 0.012, 0.03], [0, 0.05, 0], 0x3c444b, 10),
    ball([0.03, 0.006, 0.03], [0, -0.05, 0], 0x3c444b, 10),
    cube([0.012, 0.03, 0.012], [0, 0.07, 0], 0xc9ced3),
    cube([0.04, 0.008, 0.014], [0.016, 0.085, 0], 0xc9ced3),
  ]);
}

/** 横放，针尖朝前。 */
function dart(): THREE.BufferGeometry {
  return merge([
    limb(0.016, 0.016, 0.09, 0x39d98a)
      .translate(0, 0.045, 0)
      .rotateX(Math.PI / 2),
    limb(0.004, 0.002, 0.06, 0xe4e8ec)
      .rotateX(Math.PI / 2)
      .translate(0, 0, -0.045),
    ball([0.016, 0.016, 0.006], [0, 0, -0.045], 0x2aa86a),
    cube([0.05, 0.006, 0.035], [0, 0, 0.06], 0xff4d6d),
    cube([0.006, 0.05, 0.035], [0, 0, 0.06], 0xff4d6d),
  ]);
}

/** 四瓣摊开，中间是蒂。 */
function bananaPeel(): THREE.BufferGeometry {
  const flaps = [0, 1, 2, 3].flatMap((i) => {
    const turn = (i / 4) * Math.PI * 2 + 0.4;
    return [
      ball([0.05, 0.008, 0.02], [0.05, 0.012, 0], 0xffd93b).rotateY(turn),
      ball([0.02, 0.006, 0.013], [0.1, 0.006, 0], 0xe0b21f).rotateY(turn),
    ];
  });
  return merge([
    ...flaps,
    limb(0.008, 0.018, 0.05, 0xf2c92e).translate(0, 0.06, 0),
    ball([0.009, 0.006, 0.009], [0, 0.06, 0], 0x6b4a1f),
  ]);
}

function gumPack(): THREE.BufferGeometry {
  return merge([
    cube([0.05, 0.022, 0.13], [0, 0, 0], 0xff5fa2),
    cube([0.051, 0.023, 0.03], [0, 0, 0.02], 0xffffff),
    cube([0.04, 0.012, 0.03], [0, 0, -0.075], 0xffc2dc),
    ball([0.012, 0.004, 0.012], [0, 0.012, -0.03], 0xffe14d),
  ]);
}
