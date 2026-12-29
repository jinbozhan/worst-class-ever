import * as THREE from 'three';
import type { Box } from '../core/geometry.ts';
import type { GameMap, WorldView } from '../view/project.ts';

const COLORS: Record<Box['kind'], number> = {
  wall: 0xe9e2cf,
  deskTop: 0xc9975b,
  deskPanel: 0xa87a45,
  deskLeg: 0x6d7278,
  books: 0x4f7fb5,
  furniture: 0x8d6b4b,
  door: 0x7fa6b8,
};

export interface Room {
  root: THREE.Group;
  update: (view: Pick<WorldView, 'doorsOpen' | 'spots'>) => void;
  dispose: () => void;
}

/** 由规则层的碰撞盒直接生成场景，保证看到的就是会挡住视线和身体的。 */
export function buildRoom(map: GameMap): Room {
  const root = new THREE.Group();
  const cube = new THREE.BoxGeometry(1, 1, 1);
  const materials: THREE.Material[] = [];
  const paint = (color: number) => {
    const m = new THREE.MeshLambertMaterial({ color });
    materials.push(m);
    return m;
  };

  for (const kind of Object.keys(COLORS) as Box['kind'][]) {
    const boxes = map.boxes.filter((b) => b.kind === kind);
    const mesh = new THREE.InstancedMesh(cube, paint(COLORS[kind]), boxes.length);
    boxes.forEach((b, i) => {
      mesh.setMatrixAt(i, boxMatrix(b.min, b.max));
    });
    root.add(mesh);
  }

  const slab = (
    color: number,
    min: [number, number, number],
    max: [number, number, number],
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(cube, paint(color));
    const [x0, y0, z0] = min;
    const [x1, y1, z1] = max;
    mesh.applyMatrix4(boxMatrix({ x: x0, y: y0, z: z0 }, { x: x1, y: y1, z: z1 }));
    root.add(mesh);
    return mesh;
  };
  const { podium, seats } = map;
  slab(0x9c8f7a, [-2.5, -0.1, -0.25], [10.5, 0, 15.25]);
  slab(0xf6f2e6, [-2.5, 3, -0.25], [10.5, 3.1, 15.25]);
  slab(0x8a6a45, [podium.minX, 0, podium.minZ], [podium.maxX, podium.height, podium.maxZ]);
  slab(0x1f4d3a, [2.9, 1.05, 0], [7.4, 2.4, 0.04]);
  for (const s of seats) {
    slab(0x7d848c, [s.x - 0.2, 0.42, s.z - 0.05], [s.x + 0.2, 0.46, s.z + 0.3]);
  }
  for (const z of map.detentionZones) {
    slab(0xc2553d, [z.x - 0.35, 0, z.z - 0.35], [z.x + 0.35, 0.01, z.z + 0.35]);
  }

  const update = buildMovables(map, slab);

  return {
    root,
    update,
    dispose: () => {
      cube.dispose();
      for (const m of materials) m.dispose();
      root.traverse((o) => {
        if (o instanceof THREE.InstancedMesh) o.dispose();
      });
    },
  };
}

type Slab = (
  color: number,
  min: [number, number, number],
  max: [number, number, number],
) => THREE.Mesh;

/** 会随对局变化的部分：自动门和可拿走的物品。 */
function buildMovables(map: GameMap, slab: Slab): Room['update'] {
  const doors = map.doors.map(({ min, max }) =>
    slab(COLORS.door, [min.x, min.y, min.z], [max.x, max.y, max.z]),
  );
  const item = (color: number, at: { x: number; y: number; z: number }, half: number) =>
    slab(color, [at.x - half, at.y, at.z - half], [at.x + half, at.y + 0.1, at.z + half]);
  const spots = {
    lunch: item(0xff8c1a, map.spots.lunch, 0.14),
    chalkBox: item(0xffffff, map.spots.chalkBox, 0.1),
    pliers: item(0xc8402f, map.spots.pliers, 0.07),
  };

  return (view) => {
    doors.forEach((mesh, i) => (mesh.visible = !view.doorsOpen[i]));
    spots.lunch.visible = view.spots.lunch;
    spots.chalkBox.visible = view.spots.chalkBox;
    spots.pliers.visible = view.spots.pliers;
  };
}

function boxMatrix(min: Box['min'], max: Box['max']): THREE.Matrix4 {
  return new THREE.Matrix4()
    .makeScale(max.x - min.x, max.y - min.y, max.z - min.z)
    .setPosition((min.x + max.x) / 2, (min.y + max.y) / 2, (min.z + max.z) / 2);
}
