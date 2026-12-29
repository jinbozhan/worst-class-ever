import * as THREE from 'three';
import { angleDelta, type Vec3 } from '../core/vec.ts';
import { TEACHER, type FigureView, type GameMap, type WorldView } from '../view/project.ts';
import { Figure } from './Figure.ts';
import { buildRoom, type Room } from './room.ts';

const SHIRTS = [0x5b8def, 0xe07a5f, 0x81b29a, 0xf2cc8f, 0x9d79bc, 0x6fb3b8];
const HAIRS = [0x2a211c, 0x3d2b1f, 0x1c1c22];
const TEACHER_LOOK = { shirt: 0x2f2f3a, front: 0xd23c3c, hair: 0x8d8d8d };
const TEACHER_SCALE = 1.12;
const EYE_SMOOTHING = 12;
const MAX_PROJECTILES = 16;
const MAX_SMOKES = 4;
const MAX_PINGS = 32;
const CCTV = { width: 256, height: 144, margin: 16, switchSec: 3.5, pitch: -0.42 };
const PROJECTILE_COLORS = {
  chalk: 0xffffff,
  eraser: 0x3b4a7a,
  plane: 0xfff3b0,
  smoke: 0x6d7278,
  flash: 0x9fe8ff,
  dart: 0x39d98a,
};

export class SceneRenderer {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(72, 1, 0.05, 40);
  private readonly room: Room;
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
  private readonly pings = instances(
    new THREE.SphereGeometry(0.16, 10, 8),
    // 隔着桌子和人也要看得见
    new THREE.MeshBasicMaterial({ color: 0xff3b6b, depthTest: false, transparent: true }),
    MAX_PINGS,
  );
  private readonly beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.35, 0.35, 2.4, 20, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xffb03b,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
    }),
  );
  private readonly cctv = new THREE.PerspectiveCamera(70, CCTV.width / CCTV.height, 0.1, 40);
  private readonly map: GameMap;
  private eyeHeight: number | null = null;

  constructor(canvas: HTMLCanvasElement, map: GameMap) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.map = map;
    this.camera.rotation.order = 'YXZ';
    this.cctv.rotation.x = CCTV.pitch;
    this.room = buildRoom(map);
    this.teacher.root.scale.setScalar(TEACHER_SCALE);
    const sun = new THREE.DirectionalLight(0xfff3d6, 1.6);
    sun.position.set(8, 10, 4);
    this.scene.add(
      this.room.root,
      this.teacher.root,
      this.projectiles,
      this.smokes,
      this.pings,
      this.beacon,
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
    this.room.update(next);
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
      figure.setExtras(s.marked, s.prop);
      if (s.id === next.self.id || s.hidden) figure.root.visible = false;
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
    const isTeacher = next.self.id === TEACHER;
    this.teacher.root.visible = !isTeacher;
    this.renderer.render(this.scene, this.camera);
    if (isTeacher) this.drawCctv(timeSec);
  }

  dispose(): void {
    this.room.dispose();
    this.teacher.dispose();
    for (const f of this.students.values()) f.dispose();
    for (const mesh of [this.projectiles, this.smokes, this.pings]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
      mesh.dispose();
    }
    this.beacon.geometry.dispose();
    this.beacon.material.dispose();
    this.renderer.dispose();
  }

  private figureFor({ id }: FigureView): Figure {
    const existing = this.students.get(id);
    if (existing) return existing;
    const n = this.students.size;
    const figure = new Figure({
      shirt: SHIRTS[n % SHIRTS.length] ?? 0xffffff,
      front: 0xf4f1e4,
      hair: HAIRS[n % HAIRS.length] ?? 0,
    });
    this.students.set(id, figure);
    this.scene.add(figure.root);
    return figure;
  }

  /** 右上角的监控小窗，两个探头轮换。 */
  private drawCctv(timeSec: number): void {
    const { cameras } = this.map;
    const at = cameras[Math.floor(timeSec / CCTV.switchSec) % cameras.length];
    if (!at) return;
    this.cctv.position.set(at.x, at.y, at.z);
    this.teacher.root.visible = true;
    const size = this.renderer.getSize(new THREE.Vector2());
    const { width, height, margin } = CCTV;
    const x = size.x - width - margin;
    const y = size.y - height - margin;
    this.renderer.setViewport(x, y, width, height);
    this.renderer.setScissor(x, y, width, height);
    this.renderer.setScissorTest(true);
    this.renderer.render(this.scene, this.cctv);
    this.renderer.setScissorTest(false);
    this.renderer.setViewport(0, 0, size.x, size.y);
  }

  private drawEffects({ projectiles, smokes, pings, escortTo }: WorldView): void {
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
    this.pings.count = Math.min(MAX_PINGS, pings.length);
    pings.slice(-MAX_PINGS).forEach((p, i) => {
      this.pings.setMatrixAt(i, m.makeTranslation(p.x, p.y + 1, p.z));
    });
    this.beacon.visible = escortTo !== null;
    if (escortTo) this.beacon.position.set(escortTo.x, 1.2, escortTo.z);
    for (const mesh of [this.projectiles, this.smokes, this.pings]) {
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
