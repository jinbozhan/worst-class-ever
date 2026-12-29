import * as THREE from 'three';
import { angleDelta, type Vec3 } from '../core/vec.ts';
import type { GameMap, WorldView } from '../view/project.ts';
import { Figure } from './Figure.ts';
import { buildRoom } from './room.ts';

const SHIRTS = [0x5b8def, 0xe07a5f, 0x81b29a, 0xf2cc8f, 0x9d79bc, 0x6fb3b8];
const HAIRS = [0x2a211c, 0x3d2b1f, 0x1c1c22];
const TEACHER_LOOK = { shirt: 0x2f2f3a, front: 0xd23c3c, hair: 0x8d8d8d };
const TEACHER_SCALE = 1.12;
const EYE_SMOOTHING = 12;
const MAX_CHALKS = 8;

export class SceneRenderer {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(72, 1, 0.05, 40);
  private readonly room: ReturnType<typeof buildRoom>;
  private readonly teacher = new Figure(TEACHER_LOOK);
  private readonly others = new Map<string, Figure>();
  private readonly chalks: THREE.InstancedMesh;
  private eyeHeight: number | null = null;

  constructor(canvas: HTMLCanvasElement, map: GameMap) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.camera.rotation.order = 'YXZ';
    this.room = buildRoom(map);
    this.teacher.root.scale.setScalar(TEACHER_SCALE);
    this.chalks = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.04, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
      MAX_CHALKS,
    );
    this.chalks.frustumCulled = false;
    const sun = new THREE.DirectionalLight(0xfff3d6, 1.6);
    sun.position.set(8, 10, 4);
    this.scene.add(
      this.room.root,
      this.teacher.root,
      this.chalks,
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
    next.others.forEach((o, i) => {
      const figure = this.figureFor(o.id);
      place(figure.root, prev.others[i] ?? o, o, alpha);
      figure.setPose(o.pose.body, o.pose.action, timeSec);
    });
    this.drawChalks(next.chalks);

    // 坐、站、趴之间切换时视线平滑过渡
    this.eyeHeight ??= next.self.eyeHeight;
    this.eyeHeight += (next.self.eyeHeight - this.eyeHeight) * (1 - Math.exp(-EYE_SMOOTHING * dt));
    this.camera.position.copy(mix(prev.self.pos, next.self.pos, alpha));
    this.camera.position.y += this.eyeHeight;
    this.camera.rotation.set(look.pitch, look.yaw, 0);
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.room.dispose();
    this.teacher.dispose();
    for (const f of this.others.values()) f.dispose();
    this.chalks.geometry.dispose();
    (this.chalks.material as THREE.Material).dispose();
    this.chalks.dispose();
    this.renderer.dispose();
  }

  private figureFor(id: string): Figure {
    const existing = this.others.get(id);
    if (existing) return existing;
    const n = this.others.size;
    const figure = new Figure({
      shirt: SHIRTS[n % SHIRTS.length] ?? 0xffffff,
      front: 0xf4f1e4,
      hair: HAIRS[n % HAIRS.length] ?? 0,
    });
    this.others.set(id, figure);
    this.scene.add(figure.root);
    return figure;
  }

  private drawChalks(positions: readonly Vec3[]): void {
    const m = new THREE.Matrix4();
    this.chalks.count = Math.min(MAX_CHALKS, positions.length);
    positions.slice(0, MAX_CHALKS).forEach((p, i) => {
      this.chalks.setMatrixAt(i, m.setPosition(p.x, p.y, p.z));
    });
    this.chalks.instanceMatrix.needsUpdate = true;
  }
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
