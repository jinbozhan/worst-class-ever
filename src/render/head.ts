import * as THREE from 'three';
import type { Look } from './looks.ts';
import { arc, ball, cube, merge, paint } from './shapes.ts';

const RADIUS = { x: 0.165, y: 0.185, z: 0.17 };
const INK = 0x1b1b1b;
const FACE_Z = 0.92;
const SPIKES = 9;

/** 头、五官、头发都做在单位球上再整体缩放，原点在脖子。正面朝 +z。 */
export function headGeometry(look: Look): THREE.BufferGeometry {
  const ear = (x: number) => ball([0.13, 0.22, 0.17], [x, -0.08, -0.05], look.skin, 5);
  const head = merge([
    ball([1, 1, 1], [0, 0, 0], look.skin, 12),
    ear(1),
    ear(-1),
    ball([0.09, 0.09, 0.1], [0, -0.13, 1], look.skin, 5),
    ...hair(look),
    ...face(look),
  ]);
  return head.scale(RADIUS.x, RADIUS.y, RADIUS.z).translate(0, RADIUS.y, 0);
}

function shell(share: number, inflate: number, tilt: number, color: number) {
  const cap = new THREE.SphereGeometry(inflate, 12, 5, 0, Math.PI * 2, 0, Math.PI * share);
  return paint(cap.rotateX(-tilt), color);
}

function hair({ style, hair: color }: Look): THREE.BufferGeometry[] {
  const front = (width: number, y: number, x = 0) => ball([width, 0.22, 0.24], [x, y, 0.7], color);
  const back = () => shell(0.5, 1.09, 0.5, color);
  const tail = (x: number) => ball([0.27, 0.7, 0.3], [x, -0.45, -0.3], color);
  switch (style) {
    case 'short':
      return [shell(0.46, 1.09, 0.45, color), front(0.6, 0.76)];
    case 'fringe':
      return [back(), front(0.72, 0.66, 0.12)];
    case 'bob':
      return [back(), front(0.72, 0.68), ball([1.14, 0.9, 0.95], [0, -0.18, -0.32], color, 10)];
    case 'ponytail':
      return [
        back(),
        front(0.7, 0.7),
        ball([0.28, 0.75, 0.32], [0, -0.2, -1.3], color),
        ball([0.18, 0.18, 0.18], [0, 0.45, -1.08], 0xd04a5a, 6),
      ];
    case 'twin':
      return [back(), front(0.7, 0.7), tail(1.15), tail(-1.15)];
    case 'bun':
      return [back(), front(0.6, 0.74), ball([0.42, 0.4, 0.42], [0, 1.2, -0.3], color)];
    case 'spiky':
      return [shell(0.44, 1.08, 0.4, color), ...spikes(color)];
    case 'buzz':
      return [shell(0.42, 1.07, 0.36, color)];
  }
}

function spikes(color: number): THREE.BufferGeometry[] {
  const up = new THREE.Vector3(0, 1, 0);
  return Array.from({ length: SPIKES }, (_, i) => {
    const direction = new THREE.Vector3().setFromSphericalCoords(
      1,
      i % 2 === 0 ? 0.5 : 0.85,
      (i / SPIKES) * Math.PI * 2,
    );
    const turn = new THREE.Quaternion().setFromUnitVectors(up, direction);
    const { x, y, z } = direction.multiplyScalar(1.15);
    return paint(
      new THREE.ConeGeometry(0.2, 0.45, 5).applyQuaternion(turn).translate(x, y, z),
      color,
    );
  });
}

function face({ face: mood, glasses }: Look): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  for (const side of [1, -1]) {
    const x = side * 0.36;
    const brow = mood === 'stern' ? side * 0.3 : 0;
    parts.push(cube([0.26, 0.055, 0.05], [x, 0.33, FACE_Z - 0.04], 0x2a2422, brow));
    if (mood === 'sleepy') parts.push(ball([0.14, 0.05, 0.06], [x, 0.04, FACE_Z], INK, 6));
    else {
      parts.push(
        ball([0.105, 0.155, 0.07], [x, 0.04, FACE_Z], INK, 7),
        ball([0.035, 0.045, 0.03], [x + 0.04, 0.1, FACE_Z + 0.06], 0xffffff, 4),
      );
    }
    if (mood === 'happy')
      parts.push(ball([0.12, 0.07, 0.04], [side * 0.58, -0.22, 0.8], 0xe89a9a, 6));
    if (glasses) parts.push(arc(0.23, 0.03, Math.PI * 2, 0, [x, 0.04, FACE_Z + 0.12], INK));
  }
  const frown = mood === 'stern';
  parts.push(
    mood === 'open'
      ? ball([0.13, 0.09, 0.05], [0, -0.42, 0.88], 0x5a2a2a, 6)
      : arc(0.15, 0.03, Math.PI, frown ? 0 : Math.PI, [0, frown ? -0.5 : -0.36, 0.9], 0x9a4a44),
  );
  return parts;
}
