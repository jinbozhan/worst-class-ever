import * as THREE from 'three';
import type { SnackId } from '../core/observation.ts';
import type { WorldView } from '../view/project.ts';
import { ball, cube, limb, merge, rounded } from './shapes.ts';

const MAX_DESKS = 40;
const OUTLINE_SCALE = 1.14;
const BOOKS = [0x4f7fb5, 0xb5524f, 0x5a9a6e, 0x7a62a8, 0x3f8f97];
/** 吃的时候零食停在镜头前的位置 */
const MOUTH = new THREE.Vector3(0.05, -0.13, -0.32);

/** 桌上会变化的东西：立着的书、拉开的抽屉、自己抽屉里的零食。 */
export class DeskProps {
  readonly root = new THREE.Group();
  private readonly books: THREE.InstancedMesh;
  private readonly pages: THREE.InstancedMesh;
  private readonly trays: THREE.InstancedMesh;
  private readonly snacks: Record<SnackId, { food: THREE.Mesh; outline: THREE.Mesh }>;
  private readonly painted = new THREE.MeshLambertMaterial({ vertexColors: true });
  private readonly glow = new THREE.MeshBasicMaterial({ color: 0x5dff3b, side: THREE.BackSide });
  private readonly cover = new THREE.MeshLambertMaterial();
  private readonly geometries: THREE.BufferGeometry[] = [];

  constructor() {
    this.books = this.instances(new THREE.BoxGeometry(1, 1, 1), this.cover);
    this.pages = this.instances(pages(), this.painted);
    this.trays = this.instances(tray(), this.painted);
    this.snacks = {
      chips: this.snack(chips()),
      cola: this.snack(cola()),
      burger: this.snack(burger()),
    };
  }

  update(view: WorldView, camera: THREE.Camera, timeSec: number): void {
    const m = new THREE.Matrix4();
    this.pages.count = this.books.count = view.books.length;
    view.books.forEach(({ min, max }, i) => {
      m.makeScale(max.x - min.x, max.y - min.y, max.z - min.z).setPosition(
        (min.x + max.x) / 2,
        (min.y + max.y) / 2,
        (min.z + max.z) / 2,
      );
      this.books.setMatrixAt(i, m);
      this.pages.setMatrixAt(i, m);
      // 颜色跟着座位走，别人收起书时不会变色
      const color = BOOKS[Math.round(min.x * 2 + min.z * 3) % BOOKS.length];
      this.books.setColorAt(i, new THREE.Color(color));
    });
    const open = view.students.filter((s) => s.pose.drawerOpen);
    this.trays.count = open.length;
    open.forEach(({ pos }, i) => {
      this.trays.setMatrixAt(i, m.makeTranslation(pos.x, pos.y, pos.z));
    });
    for (const mesh of [this.books, this.pages, this.trays]) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    this.updateSnacks(view, camera, timeSec);
  }

  dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const material of [this.painted, this.glow, this.cover]) material.dispose();
    this.books.dispose();
    this.pages.dispose();
    this.trays.dispose();
  }

  private updateSnacks({ drawer }: WorldView, camera: THREE.Camera, timeSec: number): void {
    for (const id of Object.keys(this.snacks) as SnackId[]) {
      const { food, outline } = this.snacks[id];
      const view = drawer?.snacks.find((s) => s.id === id);
      food.visible = view !== undefined;
      if (!view) continue;
      outline.visible = view.aimed && !view.eating;
      food.position.set(view.pos.x, view.pos.y, view.pos.z);
      food.quaternion.identity();
      if (!view.eating) continue;
      camera.updateMatrixWorld();
      food.position.copy(MOUTH);
      food.position.y += Math.abs(Math.sin(timeSec * 9)) * 0.03;
      food.position.applyMatrix4(camera.matrixWorld);
      food.quaternion.copy(camera.quaternion);
    }
  }

  private snack(geometry: THREE.BufferGeometry) {
    this.geometries.push(geometry);
    const food = new THREE.Mesh(geometry, this.painted);
    const outline = new THREE.Mesh(geometry, this.glow);
    outline.scale.setScalar(OUTLINE_SCALE);
    food.add(outline);
    food.visible = false;
    this.root.add(food);
    return { food, outline };
  }

  private instances(geometry: THREE.BufferGeometry, material: THREE.Material) {
    this.geometries.push(geometry);
    const mesh = new THREE.InstancedMesh(geometry, material, MAX_DESKS);
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.castShadow = mesh.receiveShadow = true;
    this.root.add(mesh);
    return mesh;
  }
}

/** 朝向自己的两页，尺寸随书缩放。 */
function pages(): THREE.BufferGeometry {
  const lines = [0.32, 0.22, 0.12, 0.02, -0.08, -0.18, -0.28].flatMap((y, i) =>
    [-0.24, 0.24].map((x) =>
      cube([i === 6 ? 0.2 : 0.36, 0.018, 0.1], [x, y, 0.72], i === 0 ? 0xb5524f : 0x9aa3ad),
    ),
  );
  return merge([
    cube([0.455, 0.92, 0.3], [-0.24, 0, 0.55], 0xf7f1e1),
    cube([0.455, 0.92, 0.3], [0.24, 0, 0.55], 0xf7f1e1),
    ...lines,
  ]);
}

/** 相对座位摆放，与规则里零食的位置对应。里面的文具盒人人都有。 */
function tray(): THREE.BufferGeometry {
  const wood = 0xc9975a;
  const [x, y, z] = [0.55, 0.62, -0.3];
  return merge([
    cube([0.34, 0.02, 0.66], [x, y, z], 0x8d949b),
    cube([0.02, 0.09, 0.66], [x - 0.17, y + 0.035, z], wood),
    cube([0.02, 0.09, 0.66], [x + 0.17, y + 0.035, z], wood),
    cube([0.34, 0.09, 0.02], [x, y + 0.035, z - 0.33], wood),
    cube([0.34, 0.09, 0.02], [x, y + 0.035, z + 0.33], wood),
    cube([0.06, 0.04, 0.2], [x + 0.12, y + 0.03, z - 0.2], 0x3f6fb0),
  ]);
}

function burger(): THREE.BufferGeometry {
  const seeds = [0, 1, 2, 3, 4, 5].map((i) => {
    const a = (i / 6) * Math.PI * 2;
    const at: [number, number, number] = [Math.cos(a) * 0.045, 0.062, Math.sin(a) * 0.045];
    return ball([0.007, 0.005, 0.007], at, 0xfff2cf, 5);
  });
  return merge([
    ball([0.085, 0.03, 0.085], [0, -0.03, 0], 0xd98b3a, 12),
    ball([0.092, 0.014, 0.092], [0, -0.008, 0], 0x6cc04a, 10),
    ball([0.086, 0.018, 0.086], [0, 0.005, 0], 0x6b3a1f, 12),
    cube([0.125, 0.008, 0.125], [0, 0.02, 0], 0xffc83d),
    ball([0.088, 0.055, 0.088], [0, 0.025, 0], 0xe39a45, 12),
    ...seeds,
  ]);
}

function cola(): THREE.BufferGeometry {
  return merge([
    limb(0.036, 0.036, 0.13, 0xd3202c).translate(0, 0.075, 0),
    limb(0.0365, 0.0365, 0.025, 0xffffff).translate(0, 0.025, 0),
    ball([0.036, 0.008, 0.036], [0, 0.075, 0], 0xc9ced3, 10),
    ball([0.036, 0.008, 0.036], [0, -0.055, 0], 0xc9ced3, 10),
  ]);
}

function chips(): THREE.BufferGeometry {
  return merge([
    rounded([0.15, 0.05, 0.19], [0, -0.02, 0], 0.02, 0xffc21a),
    cube([0.15, 0.012, 0.02], [0, -0.02, 0.1], 0xe0a200),
    cube([0.15, 0.012, 0.02], [0, -0.02, -0.1], 0xe0a200),
    cube([0.11, 0.004, 0.06], [0, 0.007, -0.02], 0xd3202c),
    ball([0.03, 0.006, 0.022], [0, 0.007, 0.05], 0xfff0a8, 8),
  ]);
}
