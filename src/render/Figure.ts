import * as THREE from 'three';
import type { Pose } from '../core/observation.ts';

const HIP = 0.8;
const SEAT_DROP = 0.33;
const PEEK_DROP = 0.4;
const ARM_LENGTH = 0.55;

export interface FigureLook {
  shirt: number;
  /** 胸前的亮色，用来一眼分清正面和背面 */
  front: number;
  hair: number;
  /** 头顶的队友标记 */
  marker?: boolean;
}

type FigureAction = Pose['action'] | 'board';

/** 灰盒人偶：由几个基本体拼成，按姿态摆放。局部坐标中 -z 为正面。 */
export class Figure {
  readonly root = new THREE.Group();
  private readonly tilt = new THREE.Group();
  private readonly legs: THREE.Mesh;
  private readonly head = new THREE.Group();
  private readonly arm = new THREE.Group();
  private readonly disposables: { dispose: () => void }[] = [];

  constructor(look: FigureLook) {
    this.legs = this.box([0.32, HIP, 0.2], 0x2b3350, [0, -HIP / 2, 0]);
    const legPivot = new THREE.Group();
    legPivot.position.y = HIP;
    legPivot.add(this.legs);

    this.head.position.y = 1.5;
    this.head.add(
      this.box([0.24, 0.26, 0.24], 0xf0c9a4, [0, 0, 0]),
      this.box([0.27, 0.12, 0.27], look.hair, [0, 0.12, 0.01]),
      this.box([0.27, 0.24, 0.08], look.hair, [0, 0.02, 0.11]),
      this.box([0.04, 0.05, 0.01], 0x222222, [-0.06, 0, -0.125]),
      this.box([0.04, 0.05, 0.01], 0x222222, [0.06, 0, -0.125]),
    );
    this.arm.position.set(0.25, 1.3, 0);
    this.arm.add(this.box([0.1, ARM_LENGTH, 0.1], look.shirt, [0, -ARM_LENGTH / 2, 0]));

    this.tilt.add(
      legPivot,
      this.box([0.4, 0.55, 0.24], look.shirt, [0, HIP + 0.275, 0]),
      this.box([0.14, 0.45, 0.02], look.front, [0, HIP + 0.3, -0.125]),
      this.box([0.1, ARM_LENGTH, 0.1], look.shirt, [-0.25, 1.3 - ARM_LENGTH / 2, 0]),
      this.arm,
      this.head,
    );
    this.root.add(this.tilt);
    if (look.marker) this.head.add(this.box([0.12, 0.12, 0.12], 0x39d98a, [0, 0.36, 0]));
  }

  setPose(body: Pose['body'], action: FigureAction, timeSec: number): void {
    const { tilt, legs, arm, head } = this;
    const seated = body === 'seated';
    const peeking = action === 'peek';
    const crawling = body === 'crawling' && !peeking;
    this.root.visible = body !== 'expelled';
    tilt.rotation.set(crawling ? -Math.PI / 2 : 0, 0, body === 'stunned' ? 0.35 : 0);
    tilt.position.set(
      0,
      crawling ? 0.2 : seated ? -SEAT_DROP : peeking ? -PEEK_DROP : 0,
      crawling ? 1.1 : 0,
    );
    // 坐着时大腿朝前
    if (legs.parent) legs.parent.rotation.x = seated ? Math.PI / 2 : 0;
    legs.scale.y = seated ? 0.5 : 1;
    legs.position.y = (-HIP / 2) * legs.scale.y;

    const wave = Math.sin(timeSec * 14);
    arm.rotation.set(0, 0, 0);
    head.rotation.x = crawling ? 1.2 : 0;
    if (action === 'handToMouth') arm.rotation.set(2.3 + wave * 0.08, 0, -0.35);
    if (action === 'board') arm.rotation.set(2.1 + wave * 0.12, 0, wave * 0.15);
    if (action === 'write') {
      arm.rotation.x = 0.9 + wave * 0.05;
      head.rotation.x = -0.45;
    }
    if (action === 'lookDown') head.rotation.x -= 0.4;
    if (action === 'raiseHand') arm.rotation.x = Math.PI;
    if (action === 'whisper') tilt.rotation.z = 0.22;
    if (action === 'bend') tilt.rotation.set(-0.5, 0, -0.3);
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const d of this.disposables) d.dispose();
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
