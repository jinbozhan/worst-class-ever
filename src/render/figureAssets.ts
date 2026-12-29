import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** 部件顺序即骨骼序号 */
export const PARTS = ['torso', 'head', 'arm-left', 'arm-right', 'leg-left', 'leg-right'] as const;
/** 原模型头太大，会挡住学生看老师的视线 */
const HEAD_SCALE = 0.74;

const MODEL_URL = new URL('./assets/figure.glb', import.meta.url).href;
const TEACHER_URL = new URL('./assets/teacher.png', import.meta.url).href;
const STUDENT_URLS = Object.values(
  import.meta.glob<string>('./assets/student-*.png', {
    eager: true,
    query: '?url',
    import: 'default',
  }),
);

export interface FigureAssets {
  geometry: THREE.BufferGeometry;
  teacher: THREE.Texture;
  students: THREE.Texture[];
}

let loading: Promise<FigureAssets> | undefined;

/** 只下载一次，各局共用。 */
export function loadFigureAssets(): Promise<FigureAssets> {
  loading ??= load();
  return loading;
}

async function load(): Promise<FigureAssets> {
  const [model, teacher, ...students] = await Promise.all([
    new GLTFLoader().loadAsync(MODEL_URL),
    loadTexture(TEACHER_URL),
    ...STUDENT_URLS.map(loadTexture),
  ]);
  return { geometry: mergeParts(model.scene), teacher, students };
}

async function loadTexture(url: string): Promise<THREE.Texture> {
  const texture = await new THREE.TextureLoader().loadAsync(url);
  texture.flipY = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  // 模型的贴图坐标超出 0–1
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/** 六个部件合成一个蒙皮网格，每人只需一次绘制。 */
function mergeParts(model: THREE.Object3D): THREE.BufferGeometry {
  const parts = PARTS.map((name, bone) => {
    const mesh = model.getObjectByName(name);
    if (!(mesh instanceof THREE.Mesh)) throw new Error(`Figure model has no part ${name}`);
    const geometry = (mesh.geometry as THREE.BufferGeometry).clone();
    geometry.scale(mesh.scale.x, mesh.scale.y, mesh.scale.z);
    if (name === 'head') geometry.scale(HEAD_SCALE, HEAD_SCALE, HEAD_SCALE);
    const count = geometry.getAttribute('position').count;
    const index = new Uint16Array(count * 4);
    const weight = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      index[i * 4] = bone;
      weight[i * 4] = 1;
    }
    geometry.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4));
    geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
    return geometry;
  });
  return mergeGeometries(parts);
}
