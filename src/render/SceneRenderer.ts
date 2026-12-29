import * as THREE from 'three';
import { angleDelta, type Vec3 } from '../core/vec.ts';
import type { FigureView, GameMap, WorldView } from '../view/project.ts';
import { Figure } from './Figure.ts';
import { buildRoom } from './room.ts';

const SHIRTS = [0x5b8def, 0xe07a5f, 0x81b29a, 0xf2cc8f, 0x9d79bc, 0x6fb3b8];
const HAIRS = [0x2a211c, 0x3d2b1f, 0x1c1c22];
const TEACHER_LOOK = { shirt: 0x2f2f3a, front: 0xd23c3c, hair: 0x8d8d8d };
const TEACHER_SCALE = 1.12;
const EYE_SMOOTHING = 12;
const MAX_PROJECTILES = 16;
const MAX_SMOKES = 4;
const PROJECTILE_COLORS = { chalk: 0xffffff, plane: 0xfff3b0, smoke: 0x6d7278, flash: 0x9fe8ff };

export class SceneRenderer {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(72, 1, 0.05, 40);
  private readonly room: ReturnType<typeof buildRoom>;
  private readonly teacher = new Figure(TEACHER_LOOK);
  private readonly students = new Map<string, Figure>();
  private readonly projectiles = instances(
    new THREE.SphereGeometry(0.05, 8, 6),
    new THREE.MeshBasicMaterial(),
    MAX_PROJECTILES,
  );
  private readonly smokes = instances(
    new THREE.SphereGeometry(1, 20, 14),
    new THREE.MeshLambertMaterial({
      color: 0xd8d8d8,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    }),
    MAX_SMOKES,
  );
  private eyeHeight: number | null = null;

  constructor(canvas: HTMLCanvasElement, map: GameMap) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.camera.rotation.order = 'YXZ';
    this.room = buildRoom(map);
    this.teacher.root.scale.setScalar(TEACHER_SCALE);
    const sun = new THREE.DirectionalLight(0xfff3d6, 1.6);
    sun.position.set(8, 10, 4);
    this.scene.add(
      this.room.root,
      this.teacher.root,
      this.projectiles,
      this.smokes,
      sun,
      new THREE.HemisphereLight(0xffffff, 0xb8a888, 1.9),
    );
  }

  resize(width: number, height: number): void {
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }

  /** alpha 为当前时刻在 prev 与 next 两步之间的位置。 */
  draw(
    prev: WorldView,
    next: WorldView,
    alpha: number,
    look: { yaw: number; pitch: number },
    timeSec: number,
    dt: number,
  ): void {
    const { teacher: t } = next;
    place(this.teacher.root, prev.teacher, t, alpha);
    this.teacher.setPose(
      t.stunned ? 'stunned' : 'standing',
      t.motion === 'write' ? 'board' : 'none',
      timeSec,
    );
    next.students.forEach((s, i) => {
      const figure = this.figureFor(s);
      place(figure.root, prev.students[i] ?? s, s, alpha);
      figure.setPose(s.pose.body, s.pose.action, timeSec);
      if (s.id === next.self.id) figure.root.visible = false;
    });
    this.drawEffects(next);

    // 坐、站、趴之间切换时视线平滑过渡
    if (prev.self.id !== next.self.id) this.eyeHeight = null;
    this.eyeHeight ??= next.self.eyeHeight;
    this.eyeHeight += (next.self.eyeHeight - this.eyeHeight) * (1 - Math.exp(-EYE_SMOOTHING * dt));
    const from = prev.self.id === next.self.id ? prev.self : next.self;
    this.camera.position.copy(mix(from.pos, next.self.pos, alpha));
    this.camera.position.y += this.eyeHeight;
    this.camera.rotation.set(look.pitch, look.yaw, 0);
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.room.dispose();
    this.teacher.dispose();
    for (const f of this.students.values()) f.dispose();
    for (const mesh of [this.projectiles, this.smokes]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
      mesh.dispose();
    }
    this.renderer.dispose();
  }

  private figureFor({ id, mate }: FigureView): Figure {
    const existing = this.students.get(id);
    if (existing) return existing;
    const n = this.students.size;
    const figure = new Figure({
      shirt: SHIRTS[n % SHIRTS.length] ?? 0xffffff,
      front: 0xf4f1e4,
      hair: HAIRS[n % HAIRS.length] ?? 0,
      marker: mate,
    });
    this.students.set(id, figure);
    this.scene.add(figure.root);
    return figure;
  }

  private drawEffects({ projectiles, smokes }: WorldView): void {
    const m = new THREE.Matrix4();
    this.projectiles.count = Math.min(MAX_PROJECTILES, projectiles.length);
    projectiles.slice(0, MAX_PROJECTILES).forEach(({ kind, pos }, i) => {
      this.projectiles.setMatrixAt(i, m.makeTranslation(pos.x, pos.y, pos.z));
      this.projectiles.setColorAt(i, new THREE.Color(PROJECTILE_COLORS[kind]));
    });
    this.smokes.count = Math.min(MAX_SMOKES, smokes.length);
    smokes.slice(0, MAX_SMOKES).forEach(({ pos, radius }, i) => {
      this.smokes.setMatrixAt(
        i,
        m.makeScale(radius, radius, radius).setPosition(pos.x, pos.y, pos.z),
      );
    });
    for (const mesh of [this.projectiles, this.smokes]) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }
}

function instances<M extends THREE.Material>(
  geometry: THREE.BufferGeometry,
  material: M,
  max: number,
): THREE.InstancedMesh<THREE.BufferGeometry, M> {
  const mesh = new THREE.InstancedMesh(geometry, material, max);
  // 实例位置每帧变化，默认包围球不可靠
  mesh.frustumCulled = false;
  mesh.count = 0;
  return mesh;
}

interface Placed {
  pos: Vec3;
  yaw: number;
}

function place(object: THREE.Object3D, prev: Placed, next: Placed, alpha: number): void {
  object.position.copy(mix(prev.pos, next.pos, alpha));
  object.rotation.y = prev.yaw + angleDelta(prev.yaw, next.yaw) * alpha;
}

function mix(a: Vec3, b: Vec3, alpha: number): THREE.Vector3 {
  return new THREE.Vector3(a.x, a.y, a.z).lerp(new THREE.Vector3(b.x, b.y, b.z), alpha);
}
