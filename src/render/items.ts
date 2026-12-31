import * as THREE from 'three';
import type { ItemId } from '../core/observation.ts';
import type { Vec3 } from '../core/vec.ts';
import type { WorldView } from '../view/project.ts';
import { ball, cube, limb, merge } from './shapes.ts';

const OUTLINE_SCALE = 1.14;
const SPIN = 9;
/** 玩家手里最多一件，场上同种道具很少超过这么多 */
const MAX_EACH = 6;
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
  private readonly shapes: Record<ItemId, THREE.BufferGeometry> = {
    smoke: smokeCan(),
    dart: dart(),
    banana: bananaPeel(),
  };
  private readonly offered: Record<ItemId, { mesh: THREE.Mesh; outline: THREE.Mesh }>;
  private readonly loose: Record<ItemId, THREE.InstancedMesh>;
  private readonly clouds = new THREE.InstancedMesh(this.puff, this.fog, MAX_EACH);

  constructor() {
    const { smoke, dart, banana } = this.shapes;
    this.offered = {
      smoke: this.offer(smoke),
      dart: this.offer(dart),
      banana: this.offer(banana),
    };
    this.loose = {
      smoke: new THREE.InstancedMesh(smoke, this.painted, MAX_EACH),
      dart: new THREE.InstancedMesh(dart, this.painted, MAX_EACH),
      banana: new THREE.InstancedMesh(banana, this.painted, MAX_EACH),
    };
    for (const mesh of [...Object.values(this.loose), this.clouds]) {
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.root.add(mesh);
    }
  }

  update({ drawer, thrown, peels, smokes, smokeRadius }: WorldView, timeSec: number): void {
    const item = drawer?.item;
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
    for (const m of [this.painted, this.glow, this.fog]) m.dispose();
    for (const mesh of [...Object.values(this.loose), this.clouds]) mesh.dispose();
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
