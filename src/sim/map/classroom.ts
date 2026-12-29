// 地图尺寸取自 charlesnty612/worst-class-ever（MIT）的 maps.ts。
import type { Box } from '../../core/geometry.ts';
import type { NavBounds } from '../../core/nav.ts';

export const CELL = 0.125;
export const NAV_BOUNDS: NavBounds = { minX: -2.5, minZ: -0.25, maxX: 10.5, maxZ: 15.25 };

const ROOM = { width: 10.25, depth: 11.75 };
const WALL = { thickness: 0.25, height: 3 };
const CORRIDOR_MIN_X = -2.25;
const DOOR_HEIGHT = 2.1;
const DOORS = [
  { minZ: 1.5, maxZ: 2.5 },
  { minZ: 9.75, maxZ: 10.75 },
];
const OFFICE = { minZ: 12, maxX: 2.75, maxZ: 15 };
const OFFICE_DOORS = [
  { minX: -1.75, maxX: -0.75 },
  { minX: 0.75, maxX: 1.75 },
];
const DESK = {
  cols: 6,
  rows: 6,
  width: 0.75,
  depth: 0.625,
  gap: 0.75,
  originX: 1,
  originZ: 2.75,
  top: 0.75,
  under: 0.62,
  leg: 0.05,
  panelBottom: 0.25,
  panelThickness: 0.04,
};
const BOOKS_TOP = 1.05;
const EMPTY_SEATS = [0, 5, 8, 11, 20, 23, 30, 35];
const PRANKSTER_SEATS = [13, 16, 22, 25];

export interface Seat {
  index: number;
  x: number;
  z: number;
  /** 起身后站立的位置 */
  exit: { x: number; z: number };
  owner: 'classmate' | 'prankster' | 'none';
}

/** 需要走过去才能做的事 */
export type Spot = 'chalkBox' | 'lunch' | 'pliers';

export interface GameMap {
  boxes: readonly Box[];
  /** boxes 中挡视线的部分 */
  sightBlockers: readonly Box[];
  /** 办公室自动门，关着时挡视线和投掷物 */
  doors: readonly Box[];
  seats: readonly Seat[];
  podium: { minX: number; maxX: number; minZ: number; maxZ: number; height: number };
  /** 老师写板书的站位 */
  boardSpot: { x: number; z: number };
  detentionZones: readonly { x: number; z: number }[];
  patrolRoute: readonly { x: number; z: number }[];
  officeRoute: readonly { x: number; z: number }[];
  spots: Record<Spot, { x: number; y: number; z: number }>;
  /** 教室后方的监控探头，朝前俯视 */
  cameras: readonly { x: number; y: number; z: number }[];
}

export function createClassroom(): GameMap {
  const desks = Array.from({ length: DESK.cols * DESK.rows }, (_, index) => {
    const col = index % DESK.cols;
    const row = Math.floor(index / DESK.cols);
    return {
      index,
      minX: DESK.originX + col * (DESK.width + DESK.gap),
      minZ: DESK.originZ + row * (DESK.depth + DESK.gap),
      hasBooks: (col + row * 2) % 3 !== 0,
    };
  });
  const boxes = [...wallBoxes(), ...officeFurniture(), ...desks.flatMap(deskBoxes)];
  return {
    boxes,
    sightBlockers: boxes.filter((b) => b.kind !== 'deskLeg'),
    doors: OFFICE_DOORS.map((d) =>
      box('door', [d.minX, 0, ROOM.depth + 0.08], [d.maxX, DOOR_HEIGHT, OFFICE.minZ - 0.08]),
    ),
    seats: desks.map((d) => ({
      index: d.index,
      x: d.minX + DESK.width / 2,
      z: d.minZ + DESK.depth - 0.175,
      exit: { x: d.minX + DESK.width / 2, z: d.minZ + DESK.depth + DESK.gap / 2 },
      owner: seatOwner(d.index),
    })),
    podium: { minX: 3.5, maxX: 6.75, minZ: 0.25, maxZ: 1.5, height: 0.25 },
    boardSpot: { x: 5.125, z: 1 },
    detentionZones: [
      { x: 2.875, z: 1.25 },
      { x: 7.375, z: 1.25 },
      { x: 2, z: 1.25 },
      { x: 8.25, z: 1.25 },
    ],
    patrolRoute: [
      { x: 0.5, z: 5 },
      { x: 0.5, z: 10.6 },
      { x: 5, z: 11 },
      { x: 9.75, z: 10.6 },
      { x: 9.75, z: 5 },
      { x: 5, z: 2.2 },
    ],
    officeRoute: [
      { x: 0.5, z: 10.6 },
      { x: 1.25, z: 13 },
      { x: -1.25, z: 13.2 },
      { x: -1.25, z: 10.5 },
      { x: 0.5, z: 10.2 },
    ],
    spots: {
      chalkBox: { x: 5.125, y: 1.1, z: 0.15 },
      lunch: { x: 0.25, y: 0.75, z: 14.05 },
      pliers: { x: 1.96, y: 1.1, z: 13 },
    },
    cameras: [
      { x: 0.6, y: 2.6, z: 11.3 },
      { x: 9.65, y: 2.6, z: 11.3 },
    ],
  };
}

export function floorHeight(map: GameMap, x: number, z: number): number {
  const p = map.podium;
  return x >= p.minX && x <= p.maxX && z >= p.minZ && z <= p.maxZ ? p.height : 0;
}

function seatOwner(index: number): Seat['owner'] {
  if (EMPTY_SEATS.includes(index)) return 'none';
  return PRANKSTER_SEATS.includes(index) ? 'prankster' : 'classmate';
}

function box(
  kind: Box['kind'],
  [minX, minY, minZ]: [number, number, number],
  [maxX, maxY, maxZ]: [number, number, number],
): Box {
  return {
    kind,
    min: { x: minX, y: minY, z: minZ },
    max: { x: maxX, y: maxY, z: maxZ },
  };
}

function wallBoxes(): Box[] {
  const { height, thickness: t } = WALL;
  const { minX, maxX, minZ, maxZ } = NAV_BOUNDS;
  const divider = (z0: number, z1: number, y0 = 0) => box('wall', [-t, y0, z0], [0, height, z1]);
  const out = [
    box('wall', [minX, 0, minZ], [maxX, height, 0]),
    box('wall', [minX, 0, OFFICE.maxZ], [maxX, height, maxZ]),
    // 办公室以东没有房间，整块填实
    box('wall', [OFFICE.maxX, 0, ROOM.depth], [maxX, height, OFFICE.maxZ]),
    box('wall', [ROOM.width, 0, 0], [maxX, height, ROOM.depth]),
    box('wall', [minX, 0, 0], [CORRIDOR_MIN_X, height, OFFICE.maxZ]),
  ];
  const back = (x0: number, x1: number, y0 = 0) =>
    box('wall', [x0, y0, ROOM.depth], [x1, height, OFFICE.minZ]);
  let x = CORRIDOR_MIN_X;
  for (const door of OFFICE_DOORS) {
    out.push(back(x, door.minX), back(door.minX, door.maxX, DOOR_HEIGHT));
    x = door.maxX;
  }
  out.push(back(x, OFFICE.maxX));
  let z = 0;
  for (const door of DOORS) {
    out.push(divider(z, door.minZ), divider(door.minZ, door.maxZ, DOOR_HEIGHT));
    z = door.maxZ;
  }
  out.push(divider(z, ROOM.depth));
  return out;
}

function officeFurniture(): Box[] {
  return [
    box('furniture', [-0.5, 0, 13.9], [1, 0.75, 14.6]),
    box('furniture', [2, 0, 12.5], [2.75, 1.8, 13.5]),
  ];
}

function deskBoxes(d: { minX: number; minZ: number; hasBooks: boolean }): Box[] {
  const { minX, minZ } = d;
  const maxX = minX + DESK.width;
  const maxZ = minZ + DESK.depth;
  const { leg, under, top } = DESK;
  const out = [
    box('deskTop', [minX, under, minZ], [maxX, top, maxZ]),
    // 前挡板：没有它，讲台方向的低角度视线会直接看到桌底
    box('deskPanel', [minX, DESK.panelBottom, minZ], [maxX, under, minZ + DESK.panelThickness]),
  ];
  for (const x of [minX, maxX - leg]) {
    for (const z of [minZ, maxZ - leg]) {
      out.push(box('deskLeg', [x, 0, z], [x + leg, under, z + leg]));
    }
  }
  if (d.hasBooks) {
    out.push(
      box('books', [minX + 0.125, top, minZ + 0.0625], [minX + 0.625, BOOKS_TOP, minZ + 0.25]),
    );
  }
  return out;
}
