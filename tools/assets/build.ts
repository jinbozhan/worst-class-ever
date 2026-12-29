/**
 * 由 Kenney Blocky Characters 2.0 生成游戏用素材。
 * 用法：node tools/assets/build.ts "<解压目录>/Models/GLB format"
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { crc32 } from 'node:zlib';

const [source] = process.argv.slice(2);
if (!source) throw new Error('Usage: build.ts <GLB directory>');
const out = new URL('../../src/render/assets/', import.meta.url);

const STUDENTS = ['b', 'e', 'f'];
/** 衣服色相各转几分之一圈。结果都避开橙色，以免与零食混淆。 */
const TURNS = [0, 0.25, 0.5, 0.75];

writeFileSync(new URL('figure.glb', out), stripModel(readFileSync(`${source}/character-b.glb`)));
writeFileSync(new URL('teacher.png', out), texture('q'));
STUDENTS.forEach((id, i) => {
  TURNS.forEach((turn, j) => {
    const name = `student-${i * TURNS.length + j}.png`;
    writeFileSync(new URL(name, out), recolor(texture(id), turn));
  });
});

function texture(id: string): Buffer {
  return readFileSync(`${source}/Textures/texture-${id}.png`);
}

interface Gltf {
  asset: unknown;
  scene: number;
  scenes: unknown[];
  nodes: unknown[];
  meshes: { primitives: { attributes: Record<string, number>; indices: number }[] }[];
  accessors: { bufferView: number }[];
  bufferViews: { byteOffset?: number; byteLength: number }[];
}

/** 只留几何体：动作由程序摆，贴图单独加载。 */
function stripModel(glb: Buffer): Buffer {
  const jsonLength = glb.readUInt32LE(12);
  const model = JSON.parse(glb.toString('utf8', 20, 20 + jsonLength)) as Gltf;
  const data = glb.subarray(28 + jsonLength);
  const chunks: Buffer[] = [];
  const accessors: Gltf['accessors'] = [];
  const bufferViews: Gltf['bufferViews'] = [];
  let size = 0;
  const keep = (index: number): number => {
    const accessor = model.accessors[index];
    const view = accessor && model.bufferViews[accessor.bufferView];
    if (!view) throw new Error(`Missing accessor ${index}`);
    const start = view.byteOffset ?? 0;
    const bytes = pad(data.subarray(start, start + view.byteLength), 0);
    bufferViews.push({ ...view, byteOffset: size });
    accessors.push({ ...accessor, bufferView: bufferViews.length - 1 });
    chunks.push(bytes);
    size += bytes.length;
    return accessors.length - 1;
  };
  const meshes = model.meshes.map((mesh) => ({
    ...mesh,
    primitives: mesh.primitives.map(({ attributes, indices }) => ({
      attributes: Object.fromEntries(
        ['POSITION', 'NORMAL', 'TEXCOORD_0'].map((k) => [k, keep(attributes[k] ?? -1)]),
      ),
      indices: keep(indices),
    })),
  }));
  const { asset, scene, scenes, nodes } = model;
  const slim = { asset, scene, scenes, nodes, meshes, accessors, bufferViews };
  const json = pad(Buffer.from(JSON.stringify({ ...slim, buffers: [{ byteLength: size }] })), 0x20);
  const header = Buffer.from('glTF\x02\0\0\0\0\0\0\0', 'latin1');
  header.writeUInt32LE(28 + json.length + size, 8);
  return Buffer.concat([header, chunk('JSON', json), chunk('BIN\0', Buffer.concat(chunks))]);
}

function pad(bytes: Buffer, fill: number): Buffer {
  return Buffer.concat([bytes, Buffer.alloc((4 - (bytes.length % 4)) % 4, fill)]);
}

function chunk(type: string, body: Buffer): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32LE(body.length, 0);
  head.write(type, 4, 'latin1');
  return Buffer.concat([head, body]);
}

/** 贴图是调色板 PNG，只改调色板即可换衣服颜色。 */
function recolor(png: Buffer, turn: number): Buffer {
  const result = Buffer.from(png);
  const at = result.indexOf('PLTE');
  if (at < 0) throw new Error('Texture has no palette');
  const length = result.readUInt32BE(at - 4);
  for (let i = at + 4; i < at + 4 + length; i += 3) {
    result.set(rotate(result[i] ?? 0, result[i + 1] ?? 0, result[i + 2] ?? 0, turn), i);
  }
  result.writeUInt32BE(crc32(result.subarray(at, at + 4 + length)), at + 4 + length);
  return result;
}

function rotate(r: number, g: number, b: number, turn: number): [number, number, number] {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  const light = (max + min) / 510;
  const saturation = d === 0 ? 0 : d / (255 * (1 - Math.abs(2 * light - 1)));
  const sector = max === r ? (g - b) / d : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  const hue = (sector * 60 + 360) % 360;
  // 肤色、发色、眼睛、腮红保持不变
  const skin = hue > 8 && hue < 48;
  const blush = (hue <= 8 || hue > 330) && saturation < 0.45;
  if (saturation < 0.2 || light < 0.3 || skin || blush) return [r, g, b];
  const turned = hue + turn * 360;
  const channel = (n: number) => {
    const k = (n + turned / 30) % 12;
    const a = saturation * Math.min(light, 1 - light);
    return Math.round(255 * (light - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return [channel(0), channel(8), channel(4)];
}
