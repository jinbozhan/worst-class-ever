import * as THREE from 'three';
import type { Box } from '../core/geometry.ts';
import type { GameMap, WorldView } from '../view/project.ts';
import { blackboard, woodFloor } from './textures.ts';

const COLORS: Record<Box['kind'], number> = {
  wall: 0xf0e8d4,
  deskTop: 0xd9a766,
  deskPanel: 0xb98950,
  deskLeg: 0x6d7278,
  books: 0xffffff,
  furniture: 0x9c7350,
  door: 0x5f9bb5,
};
/** 书堆颜色避开橙色，以免与零食混淆 */
const BOOKS = [0x4f7fb5, 0xb5524f, 0x5a9a6e, 0x7a62a8, 0x3f8f97];
const FRAME = 0x9a6b3c;
const BOARD = { x0: 2.9, x1: 7.4, y0: 1.05, y1: 2.4 };
const WINDOWS_Z = [3, 5.8, 8.6];

type Corner = [number, number, number];
type Extent = Pick<Box, 'min' | 'max'>;

export interface Room {
  root: THREE.Group;
  update: (view: Pick<WorldView, 'doorsOpen' | 'spots'>) => void;
  dispose: () => void;
}

class RoomBuilder {
  readonly root = new THREE.Group();
  private readonly cube = new THREE.BoxGeometry(1, 1, 1);
  private readonly disposables: { dispose: () => void }[] = [this.cube];

  /** 同色的一批方块，合并成一次绘制。 */
  boxes(color: number, list: readonly Extent[], shadow = true): THREE.InstancedMesh {
    const material = this.own(new THREE.MeshLambertMaterial({ color }));
    const mesh = this.own(new THREE.InstancedMesh(this.cube, material, list.length));
    list.forEach((b, i) => {
      mesh.setMatrixAt(i, boxMatrix(b));
    });
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    this.root.add(mesh);
    return mesh;
  }

  plane(size: [number, number], at: Corner, turn: Corner, material: THREE.Material): void {
    const mesh = new THREE.Mesh(this.own(new THREE.PlaneGeometry(...size)), this.own(material));
    mesh.position.set(...at);
    mesh.rotation.set(...turn);
    mesh.receiveShadow = true;
    this.root.add(mesh);
  }

  own<T extends { dispose: () => void }>(resource: T): T {
    this.disposables.push(resource);
    return resource;
  }

  dispose(): void {
    for (const d of this.disposables) d.dispose();
  }
}

/** 由规则层的碰撞盒直接生成场景，保证看到的就是会挡住视线和身体的。 */
export function buildRoom(map: GameMap): Room {
  const b = new RoomBuilder();
  for (const kind of Object.keys(COLORS) as Box['kind'][]) {
    const boxes = map.boxes.filter((x) => x.kind === kind);
    if (boxes.length === 0) continue;
    // 阳光从窗外照进来，墙不投影
    const mesh = b.boxes(COLORS[kind], boxes, kind !== 'wall');
    if (kind === 'books') {
      boxes.forEach((_, i) => {
        mesh.setColorAt(i, new THREE.Color(BOOKS[(i * 3) % BOOKS.length]));
      });
    }
  }
  const { podium } = map;
  b.boxes(0xa87c4f, [
    box([podium.minX, 0, podium.minZ], [podium.maxX, podium.height, podium.maxZ]),
  ]);
  b.boxes(
    0x7d848c,
    map.seats.map((s) => box([s.x - 0.2, 0.42, s.z - 0.05], [s.x + 0.2, 0.46, s.z + 0.3])),
  );
  b.boxes(
    0xc2553d,
    map.detentionZones.map((z) =>
      box([z.x - 0.35, 0.005, z.z - 0.35], [z.x + 0.35, 0.015, z.z + 0.35]),
    ),
    false,
  );
  addSurfaces(b);
  addWindows(b);
  return {
    root: b.root,
    update: buildMovables(map, b),
    dispose: () => {
      b.dispose();
    },
  };
}

function addSurfaces(b: RoomBuilder): void {
  const lambert = (map: THREE.Texture) => new THREE.MeshLambertMaterial({ map: b.own(map) });
  b.plane([13, 15.5], [4, 0, 7.5], [-Math.PI / 2, 0, 0], lambert(woodFloor()));
  const ceiling = new THREE.MeshBasicMaterial({ color: 0xe9e4d6 });
  b.plane([13, 15.5], [4, 3, 7.5], [Math.PI / 2, 0, 0], ceiling);

  const { x0, x1, y0, y1 } = BOARD;
  const center: Corner = [(x0 + x1) / 2, (y0 + y1) / 2, 0.04];
  b.plane([x1 - x0, y1 - y0], center, [0, 0, 0], lambert(blackboard()));
  const edge = 0.08;
  b.boxes(FRAME, [
    box([x0 - edge, y1, 0], [x1 + edge, y1 + edge, 0.07]),
    box([x0 - edge, y0 - edge, 0], [x1 + edge, y0, 0.12]),
    box([x0 - edge, y0, 0], [x0, y1, 0.07]),
    box([x1, y0, 0], [x1 + edge, y1, 0.07]),
  ]);
}

function addWindows(b: RoomBuilder): void {
  const sky = new THREE.MeshBasicMaterial({ color: 0xcfeaff });
  const [x, y0, y1, half] = [10.24, 1.1, 2.4, 1];
  for (const z of WINDOWS_Z) {
    b.plane([half * 2, y1 - y0], [x - 0.01, (y0 + y1) / 2, z], [0, -Math.PI / 2, 0], sky);
  }
  const bar = (yA: number, yB: number, zA: number, zB: number) =>
    box([x - 0.05, yA, zA], [x, yB, zB]);
  b.boxes(
    0xffffff,
    WINDOWS_Z.flatMap((z) => [
      bar(y0 - 0.06, y0, z - half - 0.06, z + half + 0.06),
      bar(y1, y1 + 0.06, z - half - 0.06, z + half + 0.06),
      bar(y0, y1, z - half - 0.06, z - half),
      bar(y0, y1, z + half, z + half + 0.06),
      bar(y0, y1, z - 0.02, z + 0.02),
    ]),
    false,
  );
}

/** 会随对局变化的部分：自动门和可拿走的物品。 */
function buildMovables(map: GameMap, b: RoomBuilder): Room['update'] {
  const doors = map.doors.map((d) => b.boxes(COLORS.door, [d], false));
  const item = (color: number, at: { x: number; y: number; z: number }, half: number) =>
    b.boxes(color, [box([at.x - half, at.y, at.z - half], [at.x + half, at.y + 0.1, at.z + half])]);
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

function box([x0, y0, z0]: Corner, [x1, y1, z1]: Corner): Extent {
  return { min: { x: x0, y: y0, z: z0 }, max: { x: x1, y: y1, z: z1 } };
}

function boxMatrix({ min, max }: Extent): THREE.Matrix4 {
  return new THREE.Matrix4()
    .makeScale(max.x - min.x, max.y - min.y, max.z - min.z)
    .setPosition((min.x + max.x) / 2, (min.y + max.y) / 2, (min.z + max.z) / 2);
}
