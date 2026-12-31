import * as THREE from 'three';
import type { Settings } from '../core/settings.ts';
import { angleDelta, type Vec3 } from '../core/vec.ts';
import { TEACHER, type FigureView, type GameMap, type WorldView } from '../view/project.ts';
import { DeskProps } from './desk.ts';
import { ItemProps } from './items.ts';
import { Figure } from './Figure.ts';
import { lookFor, TEACHER_LOOK } from './looks.ts';
import { buildRoom, type Room } from './room.ts';

const TEACHER_SCALE = 1.12;
const EYE_SMOOTHING = 12;
const MAX_PROJECTILES = 16;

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
  private readonly beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.35, 0.35, 2.4, 20, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xffb03b,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
    }),
  );
  private readonly desks = new DeskProps();
  private readonly items = new ItemProps();
  private readonly sun = new THREE.DirectionalLight(0xffe2b0, 2.6);
  private eyeHeight: number | null = null;

  constructor(canvas: HTMLCanvasElement, map: GameMap) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.camera.rotation.order = 'YXZ';
    this.room = buildRoom(map);
    this.teacher.root.scale.setScalar(TEACHER_SCALE);
    setUpSun(this.sun);
    this.scene.add(
      this.room.root,
      this.teacher.root,
      this.projectiles,
      this.desks.root,
      this.items.root,
      this.beacon,
      this.sun,
      this.sun.target,
      new THREE.HemisphereLight(0xeaf4ff, 0xb08a5a, 1.7),
    );
  }

  resize(width: number, height: number): void {
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }

  setQuality(quality: Settings['quality']): void {
    const high = quality === 'high';
    this.sun.castShadow = high;
    this.renderer.setPixelRatio(high ? Math.min(window.devicePixelRatio, 2) : 1);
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
    this.teacher.animate(
      t.stunned ? 'stunned' : 'standing',
      t.motion === 'write' ? 'board' : 'none',
      timeSec,
      dt,
    );
    next.students.forEach((s, i) => {
      const figure = this.figureFor(s);
      place(figure.root, prev.students[i] ?? s, s, alpha);
      figure.animate(s.pose.body, s.pose.action, timeSec, dt);
      figure.setExtras(s.marked, s.prop);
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
    this.teacher.root.visible = next.self.id !== TEACHER;
    this.desks.update(next, this.camera, timeSec);
    this.items.update(next, this.camera, timeSec);
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.room.dispose();
    this.teacher.dispose();
    for (const f of this.students.values()) f.dispose();
    this.desks.dispose();
    this.items.dispose();
    this.projectiles.geometry.dispose();
    this.projectiles.material.dispose();
    this.projectiles.dispose();
    this.beacon.geometry.dispose();
    this.beacon.material.dispose();
    this.sun.dispose();
    this.renderer.dispose();
  }

  private figureFor({ id }: FigureView): Figure {
    const existing = this.students.get(id);
    if (existing) return existing;
    const figure = new Figure(lookFor(this.students.size));
    this.students.set(id, figure);
    this.scene.add(figure.root);
    return figure;
  }

  private drawEffects({ thrown, escortTo }: WorldView): void {
    const m = new THREE.Matrix4();
    const chalks = thrown.filter((p) => p.kind === 'chalk');
    this.projectiles.count = Math.min(MAX_PROJECTILES, chalks.length);
    chalks.slice(0, MAX_PROJECTILES).forEach(({ pos }, i) => {
      this.projectiles.setMatrixAt(i, m.makeTranslation(pos.x, pos.y, pos.z));
    });
    this.projectiles.instanceMatrix.needsUpdate = true;
    this.beacon.visible = escortTo !== null;
    if (escortTo) this.beacon.position.set(escortTo.x, 1.2, escortTo.z);
  }
}

function setUpSun(sun: THREE.DirectionalLight): void {
  sun.position.set(10, 9, 9);
  sun.target.position.set(4, 0, 5);
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.03;
  const { camera } = sun.shadow;
  camera.left = camera.bottom = -10;
  camera.right = camera.top = 10;
  camera.near = 1;
  camera.far = 30;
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
