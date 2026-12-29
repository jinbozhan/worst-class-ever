const SKINS = [0xf5d3b3, 0xf2c9a5, 0xe8b98f, 0xd9a37c, 0xa9744f];
const HAIRS = [0x2a2422, 0x3b2c22, 0x4f3828, 0x241f1e, 0x6b4a32];
/** 校服颜色避开橙色，以免与零食混淆 */
const TOPS = [0x3f78c9, 0xc9474a, 0x3d9a6b, 0x7a5bb5, 0x2f8f9a, 0xd46a93];

export const HAIR_STYLES = [
  'short',
  'fringe',
  'bob',
  'ponytail',
  'twin',
  'bun',
  'spiky',
  'buzz',
] as const;
export const FACES = ['open', 'sleepy', 'happy', 'stern'] as const;

export interface Look {
  skin: number;
  hair: number;
  style: (typeof HAIR_STYLES)[number];
  face: (typeof FACES)[number];
  top: number;
  glasses: boolean;
  suit: boolean;
}

export const TEACHER_LOOK: Look = {
  skin: 0xe8b98f,
  hair: 0x8a8a8a,
  style: 'short',
  face: 'stern',
  top: 0x2f3547,
  glasses: true,
  suit: true,
};

/** 只由座位顺序决定，与身份无关，不会泄露谁在捣蛋。 */
export function lookFor(index: number): Look {
  const pick = <T>(list: readonly T[], n: number): T => {
    const item = list[n % list.length];
    if (item === undefined) throw new Error('Empty look list');
    return item;
  };
  return {
    skin: pick(SKINS, index * 3 + (index >> 2)),
    hair: pick(HAIRS, index * 2 + (index >> 1)),
    style: pick(HAIR_STYLES, index * 5 + (index >> 3)),
    face: pick(FACES, index * 3 + (index >> 1)),
    top: pick(TOPS, index * 5 + (index >> 2)),
    glasses: index % 5 === 2,
    suit: false,
  };
}
