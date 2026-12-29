import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { Pose } from '../src/core/observation.ts';
import { Figure } from '../src/render/Figure.ts';
import { lookFor } from '../src/render/looks.ts';
import { createClassroom } from '../src/sim/map/classroom.ts';
import { createRules } from '../src/sim/rules.ts';

const STUDENTS = 28;
const RULES = createRules('homeroom', 'prankster');

/** below 只统计低于此高度的部分。 */
function boundsOf(index: number, body: Pose['body'], below = Infinity): THREE.Box3 {
  const figure = new Figure(lookFor(index));
  figure.animate(body, 'none', 0, 0);
  figure.root.updateMatrixWorld(true);
  const mesh = figure.root.children.find((o) => o instanceof THREE.SkinnedMesh);
  if (!mesh) throw new Error('Figure has no skinned mesh');
  const bounds = new THREE.Box3();
  const vertex = new THREE.Vector3();
  const { count } = (mesh.geometry as THREE.BufferGeometry).getAttribute('position');
  for (let i = 0; i < count; i++) {
    mesh.getVertexPosition(i, vertex);
    if (vertex.y < below) bounds.expandByPoint(vertex);
  }
  return bounds;
}

describe('画面里的人与规则里的人一样大', () => {
  it('站着不比碰撞体宽：否则看着挡路、挡视线，实际却没挡', () => {
    const { max, min } = boundsOf(0, 'standing');
    expect(max.x - min.x).toBeLessThanOrEqual(RULES.bodies.stand.radius * 2);
    expect(min.y).toBeGreaterThan(-0.03);
    expect(max.y).toBeGreaterThan(RULES.heights.standEye - 0.1);
  });

  it('坐着头高与视线判定一致，脚不穿出课桌前挡板', () => {
    const map = createClassroom();
    const seat = map.seats[0];
    const panel = map.boxes.find((b) => b.kind === 'deskPanel');
    if (!seat || !panel) throw new Error('Map has no desk');
    const { max, min } = boundsOf(0, 'seated');
    const headCenter = max.y - 0.19;
    expect(Math.abs(headCenter - RULES.heights.seatedHead)).toBeLessThan(0.06);
    // 手可以搭在桌上，只看桌面以下
    const legs = boundsOf(0, 'seated', panel.max.y);
    expect(seat.z + legs.min.z).toBeGreaterThan(panel.max.z);
    expect(min.y).toBeGreaterThan(-0.03);
  });

  it('趴着贴地，不高过桌底', () => {
    const { max, min } = boundsOf(0, 'crawling');
    expect(min.y).toBeGreaterThan(-0.06);
    expect(max.y).toBeLessThan(0.62);
  });
});

it('全班没有两个人长得一样，老师才能记住谁可疑', () => {
  const looks = Array.from({ length: STUDENTS }, (_, i) => JSON.stringify(lookFor(i)));
  expect(new Set(looks).size).toBe(STUDENTS);
});
