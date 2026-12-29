import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export type Triple = [number, number, number];

/** 给几何体刷上顶点色，并统一属性以便合并。 */
export function paint(source: THREE.BufferGeometry, color: number): THREE.BufferGeometry {
  const geometry = source.index ? source.toNonIndexed() : source;
  const { r, g, b } = new THREE.Color(color);
  const count = geometry.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) colors.set([r, g, b], i * 3);
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.deleteAttribute('uv');
  return geometry;
}

export function ball(radius: Triple, at: Triple, color: number, segments = 8) {
  const sphere = new THREE.SphereGeometry(1, segments, Math.ceil(segments * 0.7));
  return paint(sphere.scale(...radius).translate(...at), color);
}

export function cube(size: Triple, at: Triple, color: number, roll = 0) {
  return paint(new THREE.BoxGeometry(...size).rotateZ(roll).translate(...at), color);
}

export function rounded(size: Triple, at: Triple, radius: number, color: number) {
  return paint(new RoundedBoxGeometry(...size, 1, radius).translate(...at), color);
}

/** 从 top 向下伸出的一段肢体。 */
export function limb(top: number, bottom: number, length: number, color: number) {
  const tube = new THREE.CylinderGeometry(top, bottom, length, 8, 1, true);
  return paint(tube.translate(0, -length / 2, 0), color);
}

/** 圆环的一段弧，正面朝 z。 */
export function arc(
  radius: number,
  width: number,
  sweep: number,
  turn: number,
  at: Triple,
  color: number,
) {
  const ring = new THREE.TorusGeometry(radius, width, 4, 10, sweep);
  return paint(ring.rotateZ(turn).translate(...at), color);
}

export function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  return mergeGeometries(parts);
}
