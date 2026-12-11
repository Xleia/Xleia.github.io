import { STUDIO_ZONES, type StudioZone, type Vec3 } from '../data/studio';
import { loadStudioModel } from './studio-assets';
import { createShadowMap } from './studio-shadows';
import { loadStudioTexture } from './studio-textures';
import { createStudioGpuTimer } from './studio-gpu-timer';

// Studio WebGL2 主渲染器：场景几何、材质光照、阴影缓存、LOD、摄像机交互和可选 GPU 性能测量。
type Camera = {
  target: [number, number, number];
  azimuth: number;
  elevation: number;
  distance: number;
};
const HOME: Camera = { target: [0, 1.23, -0.28], azimuth: 0.34, elevation: 0.28, distance: 12.6 };
const TAU = Math.PI * 2;
const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
const rgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
const palette = {
  floor: '#6a4a34',
  plank: '#755038',
  wall: '#263249',
  left: '#1b283c',
  wood: '#825b3b',
  woodDark: '#553a2d',
  bezel: '#1a2536',
  screen: '#205078',
  keyboard: '#293949',
  metal: '#657789',
  cyan: '#62b6dc',
  gold: '#e7af72',
  darkBlue: '#102139',
  paper: '#d4c6a4',
  green: '#3a6953',
  slate: '#536574',
  navy: '#26384d',
  rug: '#344156'
};

// 顶点采用交错布局：位置 XYZ、法线 XYZ、基础颜色 RGB、自发光、材质类型及 PBR 参数。
const vertices: number[] = [];
type FurnitureGroup = 'desk' | 'bookshelf' | 'chair';
const furnitureRanges: Array<{ group: FurnitureGroup; from: number; to: number }> = [];
function legacyFurniture(group: FurnitureGroup, build: () => void) {
  const from = vertices.length;
  build();
  furnitureRanges.push({ group, from, to: vertices.length });
}
const addTri = (a: Vec3, b: Vec3, c: Vec3, normal: Vec3, col: string, emissive = 0, kind = 0) => {
  const color = rgb(col);
  for (const p of [a, b, c])
    vertices.push(
      ...p,
      ...normal,
      ...color,
      emissive,
      kind,
      kind === 2 ? 0.78 : kind === 4 ? 0.12 : 0,
      kind === 1 ? 0.65 : kind === 2 ? 0.31 : kind === 3 ? 0.95 : kind === 4 ? 0.25 : 0.86
    );
};
function quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3, n: Vec3, col: string, emit = 0, kind = 0) {
  addTri(a, b, c, n, col, emit, kind);
  addTri(a, c, d, n, col, emit, kind);
}
function box(
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  col: string,
  emit = 0,
  kind = 0
) {
  const x0 = x - w / 2,
    x1 = x + w / 2,
    y0 = y - h / 2,
    y1 = y + h / 2,
    z0 = z - d / 2,
    z1 = z + d / 2;
  quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], col, emit, kind);
  quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], col, emit, kind);
  quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], col, emit, kind);
  quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], col, emit, kind);
  quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], col, emit, kind);
  quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], col, emit, kind);
}
function cylinder(
  x: number,
  y: number,
  z: number,
  rad: number,
  height: number,
  col: string,
  emit = 0,
  segments = 12
) {
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * TAU,
      b = ((i + 1) / segments) * TAU;
    const n: Vec3 = [Math.cos((a + b) / 2), 0, Math.sin((a + b) / 2)];
    const p0: Vec3 = [x + rad * Math.cos(a), y - height / 2, z + rad * Math.sin(a)];
    const p1: Vec3 = [x + rad * Math.cos(b), y - height / 2, z + rad * Math.sin(b)];
    const p2: Vec3 = [p1[0], y + height / 2, p1[2]];
    const p3: Vec3 = [p0[0], y + height / 2, p0[2]];
    quad(p0, p1, p2, p3, n, col, emit);
    addTri([x, y + height / 2, z], p3, p2, [0, 1, 0], col, emit);
  }
}

/** 使用锥形圆柱和低多边形椭球构建更自然的家具轮廓。 */
function tapered(
  x: number,
  y: number,
  z: number,
  bottom: number,
  top: number,
  height: number,
  col: string,
  emit = 0,
  kind = 0,
  segments = 14
) {
  for (let i = 0; i < segments; i++) {
    const a = (i * TAU) / segments,
      b = ((i + 1) * TAU) / segments;
    const pa: Vec3 = [x + bottom * Math.cos(a), y - height / 2, z + bottom * Math.sin(a)];
    const pb: Vec3 = [x + bottom * Math.cos(b), y - height / 2, z + bottom * Math.sin(b)];
    const pc: Vec3 = [x + top * Math.cos(b), y + height / 2, z + top * Math.sin(b)];
    const pd: Vec3 = [x + top * Math.cos(a), y + height / 2, z + top * Math.sin(a)];
    const angle = (a + b) / 2,
      slope = (bottom - top) / height;
    const normal: Vec3 = [Math.cos(angle), slope, Math.sin(angle)];
    quad(pa, pb, pc, pd, normal, col, emit, kind);
    addTri([x, y + height / 2, z], pd, pc, [0, 1, 0], col, emit, kind);
  }
}
function ellipsoid(
  x: number,
  y: number,
  z: number,
  rx: number,
  ry: number,
  rz: number,
  col: string,
  emit = 0,
  kind = 0
) {
  const rings = 7,
    segments = 12;
  const pt = (a: number, b: number): Vec3 => [
    x + rx * Math.sin(a) * Math.cos(b),
    y + ry * Math.cos(a),
    z + rz * Math.sin(a) * Math.sin(b)
  ];
  for (let j = 0; j < rings; j++) {
    const a = (j * Math.PI) / rings,
      b = ((j + 1) * Math.PI) / rings;
    for (let i = 0; i < segments; i++) {
      const c = (i * TAU) / segments,
        d = ((i + 1) * TAU) / segments;
      const p = pt(a, c),
        q = pt(a, d),
        r = pt(b, d),
        u = pt(b, c);
      const n: Vec3 = [
        Math.sin((a + b) / 2) * Math.cos((c + d) / 2),
        Math.cos((a + b) / 2),
        Math.sin((a + b) / 2) * Math.sin((c + d) / 2)
      ];
      quad(p, q, r, u, n, col, emit, kind);
    }
  }
}

// 构建基础房间、家具和装饰几何；外部模型未加载时仍可使用此场景。
function buildScene() {
  const {
    floor,
    plank,
    wall,
    left,
    wood,
    woodDark,
    bezel,
    screen,
    keyboard,
    metal,
    cyan,
    gold,
    darkBlue,
    paper,
    green,
    slate,
    rug
  } = palette;
  // 房间外壳：地板、冷暖墙面及夜景窗户。
  box(0, -0.17, 0, 8.7, 0.26, 6.8, floor, 0, 1);
  for (let i = 0; i < 17; i++)
    box(0, -0.019, -3.12 + i * 0.389, 8.4, 0.013, 0.375, i % 4 === 0 ? '#79543a' : plank, 0, 1);
  box(0, 1.79, -3.36, 8.7, 3.85, 0.19, wall);
  box(-4.32, 1.79, 0, 0.18, 3.85, 6.8, left);
  box(0.45, 2.22, -3.236, 4.03, 1.9, 0.045, darkBlue, 0.13);
  // 抽象城市剪影和发光窗格，不对应真实地点。
  for (let i = 0; i < 17; i++) {
    const x = -1.41 + i * 0.226;
    const ht = 0.27 + 0.75 * (0.5 + 0.5 * Math.sin(i * 1.9));
    box(x, 1.31 + ht / 2, -3.203, 0.192, ht, 0.02, i % 3 === 0 ? '#162a43' : '#1d3148');
    for (let j = 0; j < 5; j++) {
      const py = 1.49 + j * 0.16;
      if (py < 1.31 + ht && Math.sin(i * 5 + j * 7) > 0.0)
        box(x - 0.05, py, -3.175, 0.025, 0.043, 0.015, j % 2 === 0 ? '#e6b888' : '#80afd5', 0.93);
    }
  }
  for (const x of [-1.56, 0.39, 2.47]) box(x, 2.2, -3.11, 0.075, 1.98, 0.13, metal);
  for (const y of [1.29, 2.21, 3.14]) box(0.45, y, -3.11, 4.09, 0.075, 0.13, metal);
  // 左侧书架：不同尺寸的书本及垂吊绿植。
  legacyFurniture('bookshelf', () => {
    for (const x of [-3.98, -2.52]) box(x, 1.45, -2.34, 0.13, 2.9, 0.92, woodDark);
    for (const y of [0.15, 0.69, 1.24, 1.8, 2.35, 2.78])
      box(-3.25, y, -2.34, 1.62, 0.082, 0.97, wood);
    const spines = ['#8b5a45', '#486d80', '#a88a5c', '#59634d', '#546981', '#a46b5a', '#71546d'];
    for (let r = 0; r < 4; r++)
      for (let i = 0; i < 12; i++) {
        const height = 0.32 + 0.14 * (0.5 + 0.5 * Math.sin(i * 2.9 + r * 2));
        box(
          -3.89 + i * 0.118,
          0.22 + r * 0.555 + height / 2,
          -1.95,
          0.09,
          height,
          0.47,
          spines[(i + r * 2) % spines.length]
        );
        if (i % 4 === 0)
          box(
            -3.89 + i * 0.118,
            0.22 + r * 0.555 + height * 0.78,
            -1.695,
            0.075,
            0.015,
            0.015,
            gold,
            0.3
          );
      }
  });
  // 主工作台：胡桃木桌、黄铜细节和分层发光显示器。
  legacyFurniture('desk', () => {
    box(0, 0.81, -0.72, 3.57, 0.14, 1.6, wood, 0, 1);
    for (const x of [-1.55, 1.55])
      for (const z of [-1.3, -0.19]) box(x, 0.39, z, 0.135, 0.78, 0.15, woodDark, 0, 1);
  });
  box(0, 1.65, -1.05, 1.85, 1.12, 0.13, bezel);
  box(0, 1.65, -0.971, 1.7, 0.96, 0.02, screen, 1.03);
  box(0, 1.32, -0.952, 1.52, 0.22, 0.014, '#173652', 0.51);
  for (let i = 0; i < 36; i++) {
    const x = -0.77 + i * 0.043;
    const y = 1.68 + 0.115 * Math.sin(i * 0.41) + 0.06 * Math.sin(i * 0.9);
    box(x, y, -0.952, 0.023, 0.027, 0.013, '#a0d9e9', 0.87);
  }
  box(0, 1.004, -1.045, 0.095, 0.27, 0.11, metal);
  box(0, 0.899, -1.025, 0.64, 0.03, 0.33, bezel);
  box(0, 0.91, -0.17, 1.0, 0.045, 0.34, keyboard);
  for (let r = 0; r < 4; r++)
    for (let i = 0; i < 15; i++)
      box(-0.43 + i * 0.062, 0.941, -0.299 + r * 0.075, 0.041, 0.008, 0.039, '#8794a5');
  box(1.04, 0.92, -0.2, 0.13, 0.05, 0.22, slate);
  cylinder(-1.12, 1.25, -1.11, 0.044, 0.68, metal);
  cylinder(-1.12, 0.94, -1.11, 0.19, 0.12, metal);
  cylinder(-1.12, 1.61, -1.11, 0.28, 0.19, gold, 0.88);
  cylinder(-0.94, 0.98, -0.36, 0.09, 0.18, paper);
  box(-0.65, 0.89, -0.33, 0.4, 0.015, 0.28, '#dbbb8a');
  // 座椅、坐垫、机械底座和独立地毯。
  box(0.04, 0.06, 1.24, 3.98, 0.035, 2.27, rug);
  legacyFurniture('chair', () => {
    box(0.04, 0.49, 0.82, 1.06, 0.2, 0.93, slate);
    box(0.04, 1.03, 1.17, 1.06, 1.12, 0.2, '#445365');
    cylinder(0.04, 0.23, 0.9, 0.065, 0.55, metal);
    for (const a of [0, 1, 2, 3, 4]) {
      const ang = (a * TAU) / 5;
      box(0.04 + Math.cos(ang) * 0.25, 0.11, 0.9 + Math.sin(ang) * 0.25, 0.36, 0.05, 0.08, bezel);
    }
  });
  // 手机屏幕用色块表现健身界面，不表示真实截图或下载入口。
  box(2.14, 0.67, 0.51, 0.87, 1.13, 0.76, woodDark, 0, 1);
  box(2.14, 1.26, 0.51, 1.0, 0.095, 0.82, wood, 0, 1);
  box(2.14, 1.64, 0.65, 0.47, 0.77, 0.09, bezel);
  box(2.14, 1.65, 0.707, 0.38, 0.65, 0.017, '#256c87', 0.65);
  box(2.14, 1.76, 0.722, 0.29, 0.1, 0.006, '#64c4d4', 0.84);
  for (let i = 0; i < 3; i++)
    box(2.14, 1.62 - i * 0.11, 0.722, 0.24, 0.027, 0.008, '#96d6e0', 0.75);
  box(2.14, 1.26, 0.57, 0.28, 0.055, 0.25, metal);
  // 实验区：工作台、仪器及青色发光部件。
  box(3.16, 0.85, -1.97, 1.75, 0.12, 1.08, wood, 0, 1);
  for (const x of [2.46, 3.87]) box(x, 0.4, -2.05, 0.13, 0.86, 0.15, bezel);
  box(2.98, 1.5, -2.43, 0.75, 0.72, 0.11, bezel);
  box(2.98, 1.52, -2.359, 0.65, 0.58, 0.025, '#215274', 0.87);
  for (let i = 0; i < 6; i++)
    box(2.75 + i * 0.08, 1.37 + 0.035 * Math.sin(i), -2.338, 0.042, 0.09, 0.018, cyan, 0.72);
  box(3.66, 1.1, -2.16, 0.48, 0.45, 0.5, '#3e4e67');
  cylinder(3.66, 1.36, -2.16, 0.125, 0.2, cyan, 0.9);
  box(3.36, 2.1, -2.88, 1.35, 0.09, 0.55, woodDark);
  box(2.99, 2.25, -2.8, 0.22, 0.24, 0.2, paper);
  box(3.37, 2.25, -2.8, 0.21, 0.24, 0.2, '#59758a');
  // 私人角落：布艺沙发、植物、留言板、装饰画及灯具。
  box(-2.84, 0.37, 1.7, 1.73, 0.5, 0.96, '#455969');
  box(-2.84, 0.78, 2.1, 1.72, 0.87, 0.21, '#34475a');
  for (const x of [-3.58, -2.1]) box(x, 0.62, 1.7, 0.2, 0.52, 0.94, '#3d5062');
  box(-2.58, 0.68, 1.44, 0.54, 0.15, 0.48, '#847766');
  box(-3.01, 1.93, -3.16, 0.88, 0.66, 0.055, '#9b7956');
  box(-3.01, 1.93, -3.115, 0.6, 0.38, 0.02, paper);
  cylinder(-3.85, 0.44, 0.57, 0.18, 0.57, woodDark);
  cylinder(-3.85, 0.83, 0.57, 0.1, 0.33, green);
  for (let i = 0; i < 7; i++) {
    const a = (i * TAU) / 7;
    box(
      -3.85 + Math.cos(a) * 0.22,
      1.08 + Math.sin(a * 2) * 0.07,
      0.57 + Math.sin(a) * 0.17,
      0.27,
      0.055,
      0.16,
      '#407c60'
    );
  }
  // 夜间氛围光。
  box(-1.2, 0.884, -1.09, 0.62, 0.005, 0.56, '#d6a071', 0.2);
  box(3.47, 0.9, -2.07, 0.5, 0.005, 0.46, '#497a9a', 0.31);

  // V0.3 家具细节：桌边、抽屉、黄铜把手和走线槽。
  legacyFurniture('desk', () => {
    box(0, 0.715, -0.7, 3.49, 0.05, 1.51, '#3b291f', 0, 1);
    box(0, 0.875, -0.7, 3.5, 0.024, 1.55, '#a5764e', 0, 1);
    for (const x of [-0.82, 0.82]) {
      box(x, 0.55, 0.06, 1.28, 0.31, 0.052, '#63422e', 0, 1);
      box(x, 0.55, 0.096, 0.43, 0.027, 0.026, '#c2a076', 0.11, 2);
    }
    box(0, 0.53, -1.45, 2.65, 0.09, 0.07, '#2c313c', 0, 2);
    for (const x of [-1.52, 1.52])
      for (const z of [-1.26, -0.2]) box(x, 0.08, z, 0.19, 0.062, 0.19, '#222b33', 0, 2);
  });
  // 桌面外设：音箱、耳机、杯垫、陶瓷杯和便签。
  for (const x of [-0.98, 1.18]) {
    box(x, 1.038, -1.035, 0.27, 0.38, 0.28, '#1c2733', 0, 2);
    cylinder(x, 1.075, -0.873, 0.105, 0.029, '#344b60', 0, 18);
    cylinder(x, 1.075, -0.851, 0.065, 0.01, '#121e2b', 0, 18);
  }
  box(-0.96, 0.895, -0.37, 0.27, 0.016, 0.27, '#926b4c', 0, 1);
  cylinder(-0.96, 0.995, -0.37, 0.086, 0.15, '#e5d5bb', 0, 18);
  cylinder(-0.96, 1.073, -0.37, 0.065, 0.018, '#483022', 0, 18);
  for (let i = 0; i < 4; i++)
    box(
      -0.53 + i * 0.004,
      0.884 + i * 0.006,
      -0.36,
      0.33,
      0.007,
      0.23,
      i % 2 ? '#ccb392' : '#ecdbbb',
      0,
      3
    );
  for (let i = 0; i < 13; i++) {
    const a = Math.PI * (i / 12);
    ellipsoid(
      1.5 + Math.cos(a) * 0.2,
      1.12 + Math.sin(a) * 0.34,
      -1.11,
      0.033,
      0.035,
      0.045,
      '#222e3c',
      0,
      2
    );
  }
  box(1.35, 0.89, -1.08, 0.14, 0.045, 0.15, '#304252', 0, 2);

  // 台灯：喇叭形黄铜灯罩及柔和的下部扩散光。
  tapered(-1.12, 1.62, -1.11, 0.29, 0.12, 0.22, '#cb9961', 0.2, 2, 20);
  tapered(-1.12, 1.49, -1.11, 0.23, 0.18, 0.045, '#fff1c7', 0.64, 4, 20);
  cylinder(-1.12, 1.67, -1.11, 0.073, 0.055, '#efe0c2', 0.27, 16);
  // 显示器：标题、边框、字幕轨道和波形标记。
  box(0, 2.205, -0.962, 1.68, 0.018, 0.022, '#65879b', 0.12, 2);
  box(0, 1.51, -0.949, 1.37, 0.022, 0.015, '#29627b', 0.23, 2);
  for (let i = 0; i < 5; i++)
    box(
      -0.56 + i * 0.27,
      1.35,
      -0.936,
      0.18,
      0.019,
      0.015,
      i % 2 === 0 ? '#5794b2' : '#3b6c92',
      0.42
    );
  ellipsoid(0.67, 1.97, -0.944, 0.035, 0.035, 0.012, '#78dfd5', 0.92, 4);

  // 书架结构、标签、书堆和垂吊植物。
  legacyFurniture('bookshelf', () => {
    box(-3.26, 0.1, -1.92, 1.58, 0.09, 0.95, '#3d2d26', 0, 1);
    for (const level of [0, 1, 2, 3])
      for (const i of [1, 4, 8, 10]) {
        const x = -3.89 + i * 0.118;
        box(x, 0.34 + level * 0.555, -1.696, 0.075, 0.022, 0.019, '#d2bb89', 0.1, 2);
      }
    for (let i = 0; i < 4; i++) {
      box(
        -3.77 + i * 0.042,
        2.55 + i * 0.017,
        -1.9,
        0.46,
        0.032,
        0.32,
        ['#4b6672', '#9d735b', '#a89976', '#53634d'][i],
        0,
        3
      );
    }
    tapered(-2.72, 2.52, -1.94, 0.15, 0.23, 0.24, '#796650', 0, 1);
    for (let i = 0; i < 9; i++) {
      const a = (i * TAU) / 9;
      ellipsoid(
        -2.72 + Math.cos(a) * 0.2,
        2.76 + Math.sin(a * 2) * 0.09,
        -1.94 + Math.sin(a) * 0.16,
        0.12,
        0.17,
        0.09,
        '#426d55',
        0,
        3
      );
    }
  });
  // 窗框深度、窗台、竖框、室外灯光与暖色灯带。
  box(0.45, 1.225, -3.05, 4.2, 0.095, 0.25, '#283747', 0, 2);
  box(0.45, 3.2, -3.12, 4.23, 0.12, 0.21, '#394a5b', 0, 2);
  for (let i = 0; i < 7; i++) {
    const x = -1.18 + i * 0.53;
    box(x, 2.95, -3.13, 0.025, 0.08, 0.008, i % 2 === 0 ? '#f2c68e' : '#a0b5cd', 0.68, 4);
  }
  box(-0.65, 3.45, -3.17, 2.2, 0.035, 0.07, '#d3a06a', 0.37, 2);
  for (const x of [-1.72, 2.59]) box(x, 2.2, -3.09, 0.14, 2.05, 0.18, '#334257', 0, 3);

  // 实验台：微型服务器、线路、仪表按键和玻璃管。
  box(3.2, 0.925, -1.93, 1.34, 0.025, 0.83, '#374b59', 0, 2);
  box(3.75, 1.28, -1.76, 0.29, 0.61, 0.28, '#1f2b37', 0, 2);
  for (let i = 0; i < 4; i++)
    box(
      3.75,
      1.07 + i * 0.12,
      -1.602,
      0.18,
      0.018,
      0.013,
      i % 2 === 0 ? '#6cc4c7' : '#658ca5',
      0.55,
      4
    );
  for (let i = 0; i < 4; i++) {
    const x = 2.69 + i * 0.25;
    box(x, 1.01, -1.76, 0.14, 0.018, 0.23, '#396d6b', 0.23, 2);
    box(x, 1.03, -1.7, 0.045, 0.012, 0.025, '#bcdfba', 0.49, 4);
  }
  tapered(3.44, 1.31, -2.14, 0.095, 0.075, 0.38, '#7fa4b3', 0.1, 4, 16);
  ellipsoid(3.44, 1.5, -2.14, 0.1, 0.09, 0.1, '#5acbce', 0.75, 4);
  for (let i = 0; i < 3; i++)
    box(2.83 + i * 0.12, 1.62, -2.324, 0.075, 0.017, 0.019, '#b7e1ef', 0.66, 4);

  // Train Libre 展示手机：屏幕层次、支架和状态指示灯。
  box(2.14, 1.64, 0.727, 0.37, 0.65, 0.009, '#1e475e', 0.45, 4);
  box(2.14, 1.87, 0.738, 0.27, 0.061, 0.009, '#78bfd2', 0.72, 4);
  for (let i = 0; i < 4; i++)
    box(
      2.04 + i * 0.069,
      1.65 + (i % 2) * 0.04,
      0.737,
      0.05,
      0.075 + (i % 2) * 0.08,
      0.008,
      i === 2 ? '#7abf9a' : '#4d9ab2',
      0.56,
      4
    );
  box(2.14, 1.42, 0.738, 0.25, 0.014, 0.008, '#8bc1c2', 0.65, 4);

  // 关于区：沙发靠垫、缝线、纸质装饰和落地灯。
  for (const x of [-3.2, -2.49]) ellipsoid(x, 0.68, 1.53, 0.31, 0.14, 0.32, '#75858c', 0, 3);
  for (const x of [-3.46, -2.24]) box(x, 0.65, 1.69, 0.035, 0.36, 0.7, '#263747', 0, 3);
  box(-2.99, 1.93, -3.087, 0.62, 0.42, 0.02, '#685d50', 0, 1);
  box(-2.99, 1.95, -3.071, 0.39, 0.013, 0.009, '#b9d4cf', 0.18, 4);
  for (let i = 0; i < 4; i++)
    box(-3.14 + i * 0.09, 1.82, -3.07, 0.045, 0.045, 0.009, '#bba27d', 0.11, 3);
  tapered(-3.82, 0.65, 0.57, 0.22, 0.15, 0.25, '#81634e', 0, 1);
  for (let i = 0; i < 10; i++) {
    const a = (i * TAU) / 10;
    ellipsoid(
      -3.83 + Math.cos(a) * 0.2,
      1.16 + Math.sin(i * 2.9) * 0.13,
      0.57 + Math.sin(a) * 0.18,
      0.115,
      0.17,
      0.075,
      i % 3 ? '#457859' : '#638d65',
      0,
      3
    );
  }

  // V0.8 冷暖光细节：使用低成本几何装饰与家具内嵌 LED 灯带，保持柔和效果。
  // 主工作台前缘的暖色间接光。
  box(0, 0.739, 0.058, 3.12, 0.014, 0.022, '#b67f53', 0.22, 4);
  for (const x of [-1.42, 1.42]) box(x, 0.67, -0.7, 0.022, 0.085, 1.22, '#70513b', 0, 1);

  // 夜景窗右侧的深木色墙板。
  for (let i = 0; i < 7; i++) {
    const x = 2.85 + i * 0.205;
    box(x, 1.91, -3.225, 0.065, 2.44, 0.045, i % 3 === 0 ? '#47372d' : '#3e3230', 0, 1);
  }
  // 实验台青色底灯及书架暖色引导灯。
  box(3.18, 0.759, -1.53, 1.28, 0.016, 0.02, '#4d93a6', 0.19, 4);
  box(-3.25, 2.69, -1.81, 1.35, 0.017, 0.025, '#d1a16d', 0.18, 4);

  // 私人角落：圆形矮桌、相框及黄铜桌边。
  cylinder(-2.06, 0.48, 1.65, 0.36, 0.052, '#74513b', 0, 20);
  cylinder(-2.06, 0.28, 1.65, 0.045, 0.42, '#455060', 0, 14);
  box(-2.93, 2.66, -3.13, 0.92, 0.48, 0.046, '#58463b', 0, 1);
  box(-2.93, 2.66, -3.094, 0.76, 0.33, 0.015, '#6d7c83', 0.1, 3);
  box(-2.93, 2.52, -3.081, 0.42, 0.019, 0.012, '#b9d2cc', 0.16, 4);
}
buildScene();
const baseSceneVertices = vertices.slice();

const vert = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPosition;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec3 aColor;
layout(location=3) in float aEmissive;
layout(location=4) in float aMaterial;
layout(location=5) in float aMetallic;
layout(location=6) in float aRoughness;
uniform vec3 uEye; uniform vec3 uRight; uniform vec3 uUp; uniform vec3 uForward;
uniform float uFocal; uniform float uAspect;
uniform vec3 uLightEye, uLightRight, uLightUp, uLightForward;
out vec3 vWorld; out vec3 vNormal; out vec3 vColor; out float vEmit; out float vMaterial; out float vDistance;
out vec3 vShadowClip;
out float vMetallic; out float vRoughness;
void main(){
  vec3 rel=aPosition-uEye;
  float d=dot(rel,uForward);
  gl_Position=vec4(dot(rel,uRight)*uFocal/uAspect, dot(rel,uUp)*uFocal, (d*500.05-50.0)/499.95, d);
  vWorld=aPosition; vNormal=aNormal; vColor=aColor; vEmit=aEmissive; vMaterial=aMaterial; vDistance=d; vMetallic=aMetallic; vRoughness=aRoughness;
  vec3 shadowRel=aPosition-uLightEye;
  float shadowDepth=dot(shadowRel,uLightForward);
  vShadowClip=vec3(dot(shadowRel,uLightRight)/6.0,dot(shadowRel,uLightUp)/5.0,(shadowDepth-9.0)/9.0);
}`;
const frag = `#version 300 es
precision highp float;
in vec3 vWorld; in vec3 vNormal; in vec3 vColor; in float vEmit; in float vMaterial; in float vDistance;
in vec3 vShadowClip;
in float vMetallic; in float vRoughness;
uniform vec3 uEye;
uniform sampler2D uWalnutAlbedo, uWalnutRoughness, uFabricAlbedo, uFabricRoughness;
uniform highp sampler2DShadow uShadowMap;
uniform bool uHasShadow;
uniform vec2 uShadowPixel;
out vec4 outputColor;
const float PI=3.14159265;

float distributionGGX(vec3 N,vec3 H,float roughness) {
  float a=roughness*roughness, a2=a*a;
  float NdotH=max(dot(N,H),0.0);
  float den=NdotH*NdotH*(a2-1.0)+1.0;
  return a2/max(PI*den*den,0.0001);
}
float geometrySchlickGGX(float NdotV,float roughness) {
  float k=(roughness+1.0)*(roughness+1.0)/8.0;
  return NdotV/max(NdotV*(1.0-k)+k,0.0001);
}
vec3 fresnelSchlick(float cosTheta,vec3 F0) {
  return F0+(1.0-F0)*pow(1.0-cosTheta,5.0);
}
vec3 specularBRDF(vec3 N,vec3 V,vec3 L,float roughness,vec3 F0) {
  vec3 H=normalize(V+L);
  float NdotV=max(dot(N,V),0.001),NdotL=max(dot(N,L),0.0);
  float D=distributionGGX(N,H,roughness);
  float G=geometrySchlickGGX(NdotV,roughness)*geometrySchlickGGX(NdotL,roughness);
  vec3 F=fresnelSchlick(max(dot(H,V),0.0),F0);
  return D*G*F/max(4.0*NdotV*NdotL,0.001);
}
float shadowVisibility(vec3 N) {
  if(!uHasShadow)return 1.0;
  vec3 p=vShadowClip*0.5+0.5;
  if(p.x<=0.01||p.x>=0.99||p.y<=0.01||p.y>=0.99||p.z<=0.0||p.z>=1.0)return 1.0;
  float bias=max(0.001,0.0025*(1.0-max(N.y,0.0)));
  float sum=0.0;
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){
    sum+=texture(uShadowMap,vec3(p.xy+vec2(float(x),float(y))*uShadowPixel,p.z-bias));
  }
  return 0.32+0.68*(sum/9.0);
}
void main() {
  vec3 N=normalize(vNormal);
  vec3 V=normalize(uEye-vWorld);
  vec3 L1=vec3(-1.12,2.55,-1.11)-vWorld;
  vec3 L2=vec3(.0,1.72,-.91)-vWorld;
  vec3 L3=vec3(3.65,1.37,-2.15)-vWorld;
  float warm=max(dot(N,normalize(L1)),0.0)*5.8/(2.6+dot(L1,L1));
  float screen=max(dot(N,normalize(L2)),0.0)*2.4/(2.0+dot(L2,L2));
  float lab=max(dot(N,normalize(L3)),0.0)*1.9/(1.6+dot(L3,L3));
  float roughness=clamp(vRoughness,.12,1.0),metallic=clamp(vMetallic,0.0,1.0);
  vec3 albedo=vColor;
  if(vMaterial>.5&&vMaterial<1.5) {
    vec2 uv=vWorld.xz*vec2(.53,1.34);
    vec3 tex=texture(uWalnutAlbedo,uv).rgb;
    albedo*=mix(vec3(1.0),clamp(tex/vec3(.58,.42,.30),vec3(.65),vec3(1.4)),.35);
    roughness=mix(roughness,texture(uWalnutRoughness,uv).r,.45);
  }else if(vMaterial>1.5&&vMaterial<2.5){
    // 优先使用 glTF 材质提供的金属度等 BRDF 参数。
  }else if(vMaterial>2.5&&vMaterial<3.5){
    vec2 fabricUV=vWorld.xz*2.25+vec2(vWorld.y*.65);
    albedo*=mix(vec3(1.0),clamp(texture(uFabricAlbedo,fabricUV).rgb/.84,vec3(.7),vec3(1.3)),.28);
    roughness=mix(roughness,texture(uFabricRoughness,fabricUV).r,.32);
  }
  roughness=clamp(roughness,.12,1.0);
  vec3 F0=mix(vec3(.04),albedo,metallic);
  float visibility=shadowVisibility(N);
  vec3 ambient=mix(vec3(.19,.24,.32),vec3(.40,.42,.44),clamp(N.y*.5+.5,0.0,1.0));
  vec3 diffuse=ambient+warm*visibility*vec3(.98,.70,.46)+screen*vec3(.32,.59,1.05)+lab*vec3(.36,.85,1.06);
  vec3 c=albedo*(1.0-metallic)*diffuse;
  c+=specularBRDF(N,V,normalize(L1),roughness,F0)*warm*visibility*vec3(1.2,.86,.61)*.58;
  c+=specularBRDF(N,V,normalize(L2),roughness,F0)*screen*vec3(.47,.72,1.2)*.45;
  c+=specularBRDF(N,V,normalize(L3),roughness,F0)*lab*vec3(.40,.85,1.12)*.32;
  c+=vColor*vEmit*1.05;
  float fog=clamp((vDistance-8.0)/21.0,0.0,.35);
  c=mix(c,vec3(.045,.072,.12),fog);
  c=vec3(1.0)-exp(-max(c,vec3(0.0))*1.25);
  outputColor=vec4(pow(c,vec3(.85)),1.0);
}`;

// 编译单个 GLSL 着色器；编译失败时交由初始化错误处理。
function compile(gl: WebGL2RenderingContext, kind: number, code: string) {
  const sh = gl.createShader(kind);
  if (!sh) throw new Error('WebGL Shader allocation failed');
  gl.shaderSource(sh, code);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const msg = gl.getShaderInfoLog(sh);
    gl.deleteShader(sh);
    throw new Error(msg ?? 'Shader compile failed');
  }
  return sh;
}
// 初始化 GPU 程序、顶点缓冲和渲染状态。
function setup(gl: WebGL2RenderingContext) {
  const program = gl.createProgram();
  if (!program) throw new Error('WebGL program allocation failed');
  const vs = compile(gl, gl.VERTEX_SHADER, vert),
    fs = compile(gl, gl.FRAGMENT_SHADER, frag);
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw new Error(gl.getProgramInfoLog(program) ?? 'Shader link failed');
  const buffer = gl.createBuffer(),
    vao = gl.createVertexArray();
  if (!buffer || !vao) throw new Error('WebGL buffer allocation failed');
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW);
  const stride = 13 * 4;
  for (const [index, size, offset] of [
    [0, 3, 0],
    [1, 3, 3],
    [2, 3, 6],
    [3, 1, 9],
    [4, 1, 10],
    [5, 1, 11],
    [6, 1, 12]
  ]) {
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(index, size, gl.FLOAT, false, stride, offset * 4);
  }
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  gl.enable(gl.CULL_FACE);
  gl.cullFace(gl.BACK);
  return { program, vao, buffer, count: vertices.length / 13 };
}
function basis(camera: Camera) {
  const a = camera.azimuth,
    e = camera.elevation;
  const offset: Vec3 = [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)];
  const eye: Vec3 = [
    camera.target[0] + offset[0] * camera.distance,
    camera.target[1] + offset[1] * camera.distance,
    camera.target[2] + offset[2] * camera.distance
  ];
  const right: Vec3 = [Math.cos(a), 0, -Math.sin(a)];
  const up: Vec3 = [-Math.sin(a) * Math.sin(e), Math.cos(e), -Math.cos(a) * Math.sin(e)];
  const forward: Vec3 = [-offset[0], -offset[1], -offset[2]];
  return { eye, right, up, forward };
}
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

export async function mountStudio(): Promise<void> {
  const root = document.querySelector<HTMLElement>('[data-studio]');
  if (!root) return;
  const canvas = root.querySelector<HTMLCanvasElement>('[data-studio-canvas]');
  const stage = root.querySelector<HTMLElement>('[data-studio-stage]');
  const fallback = root.querySelector<HTMLElement>('[data-studio-fallback]');
  const details = root.querySelector<HTMLElement>('[data-studio-details]');
  const reset = root.querySelector<HTMLButtonElement>('[data-studio-reset]');
  const view = root.querySelector<HTMLButtonElement>('[data-studio-view]');
  const note = root.querySelector<HTMLElement>('[data-studio-error]');
  const quality = root.querySelector<HTMLSelectElement>('[data-studio-quality]');
  if (!canvas || !stage || !fallback || !details || !reset || !view) return;

  // 内置家具作为可靠兜底；独立 glTF 模型加载并通过校验后才移除对应旧几何。
  // 预先构建高低两级几何，只在距离或画质导致 LOD 切换时重新上传静态缓冲。
  type Level = 'high' | 'low';
  const furnitureKeys = ['desk', 'bookshelf', 'chair'] as const;
  const assetURLs = [
    ...furnitureKeys.flatMap((id) =>
      [...(['high', 'low'] as const)].map((level) => ({
        id,
        level,
        url: `/models/studio/${id}${level === 'low' ? '-low' : ''}.gltf`
      }))
    ),
    { id: 'lamp' as const, level: 'high' as const, url: '/models/studio/pendant-lamp.gltf' }
  ];
  const assetLoadStart = performance.now();
  const results = await Promise.allSettled(assetURLs.map((asset) => loadStudioModel(asset.url)));
  const modelFetchAndParseMs = performance.now() - assetLoadStart;
  const found = new Map<string, Awaited<ReturnType<typeof loadStudioModel>>>();
  results.forEach((result, i) => {
    if (result.status === 'fulfilled')
      found.set(assetURLs[i].id + ':' + assetURLs[i].level, result.value);
    else console.warn('Studio asset fallback:', assetURLs[i].url, result.reason);
  });
  const buildLevel = (level: Level): Float32Array => {
    const enabled = new Set<FurnitureGroup>();
    const imported: Array<Awaited<ReturnType<typeof loadStudioModel>>> = [];
    for (const id of furnitureKeys) {
      const model = found.get(id + ':' + level) ?? found.get(id + ':high');
      if (model) {
        enabled.add(id);
        imported.push(model);
      }
    }
    const lamp = found.get('lamp:high');
    if (lamp) imported.push(lamp);
    const ranges = furnitureRanges
      .filter((range) => enabled.has(range.group))
      .sort((a, b) => a.from - b.from);
    const packed: number[] = [];
    let cursor = 0;
    for (const range of ranges) {
      for (let i = cursor; i < range.from; i++) packed.push(baseSceneVertices[i]);
      cursor = range.to;
    }
    for (let i = cursor; i < baseSceneVertices.length; i++) packed.push(baseSceneVertices[i]);
    for (const model of imported)
      for (const item of model)
        packed.push(
          ...item.position,
          ...item.normal,
          ...item.albedo,
          item.emissive,
          item.kind,
          item.metallic,
          item.roughness
        );
    return new Float32Array(packed);
  };
  const meshLevels = { high: buildLevel('high'), low: buildLevel('low') };
  let currentLOD: Level = 'high';
  vertices.length = 0;
  for (const n of meshLevels.high) vertices.push(n);
  const loaded = furnitureKeys.filter((id) => found.has(id + ':high')).length;
  const runtimeStatus = root.querySelector<HTMLElement>('[data-studio-runtime-status]');
  if (runtimeStatus)
    runtimeStatus.textContent = `独立家具 ${loaded}/3 · LOD: 高 · ${found.has('lamp:high') ? '吊灯已加载' : '吊灯使用回退'}`;

  const candidate = canvas.getContext('webgl2', {
    alpha: false,
    antialias: true,
    powerPreference: 'high-performance'
  });
  if (!candidate) {
    if (note) {
      note.hidden = false;
      note.textContent = '此设备无法初始化 WebGL2，已使用完整的 2D 导航。';
    }
    return;
  }
  const gl: WebGL2RenderingContext = candidate;
  const canvasEl: HTMLCanvasElement = canvas,
    stageEl: HTMLElement = stage,
    fallbackEl: HTMLElement = fallback,
    detailsEl: HTMLElement = details,
    viewEl: HTMLButtonElement = view;
  let graphics: ReturnType<typeof setup>;
  try {
    graphics = setup(gl);
  } catch (error) {
    console.warn('Studio WebGL initialization failed', error);
    if (note) {
      note.hidden = false;
      note.textContent = '3D 图形初始化失败，已保留 2D 入口。';
    }
    return;
  }
  const loc = (name: string) => gl.getUniformLocation(graphics.program, name);
  const uniforms = {
    eye: loc('uEye'),
    right: loc('uRight'),
    up: loc('uUp'),
    forward: loc('uForward'),
    focal: loc('uFocal'),
    aspect: loc('uAspect'),
    lightEye: loc('uLightEye'),
    lightRight: loc('uLightRight'),
    lightUp: loc('uLightUp'),
    lightForward: loc('uLightForward'),
    shadowMap: loc('uShadowMap'),
    hasShadow: loc('uHasShadow'),
    shadowPixel: loc('uShadowPixel'),
    albedo: loc('uWalnutAlbedo'),
    roughness: loc('uWalnutRoughness'),
    fabricAlbedo: loc('uFabricAlbedo'),
    fabricRoughness: loc('uFabricRoughness')
  };
  const light = basis({ target: [0, 0, -0.6], azimuth: -0.42, elevation: 0.92, distance: 9.0 });
  const gpuTimer = createStudioGpuTimer(gl);
  type Quality = 'low' | 'balanced' | 'high';
  const qualityProfiles: Record<Quality, { pixelRatio: number; shadowSize: number }> = {
    low: { pixelRatio: 1, shadowSize: 512 },
    balanced: { pixelRatio: 1.5, shadowSize: 1024 },
    high: { pixelRatio: 1.75, shadowSize: 1536 }
  };
  const hardware = navigator as Navigator & { deviceMemory?: number };
  let selectedQuality: Quality =
    (hardware.deviceMemory !== undefined && hardware.deviceMemory <= 4) ||
    navigator.hardwareConcurrency <= 4
      ? 'low'
      : 'balanced';
  if (quality) quality.value = selectedQuality;
  let shadow: ReturnType<typeof createShadowMap> | undefined;
  let shadowDirty = true;
  let benchStart = 0,
    benchLast = 0;
  const frameTimes: number[] = [],
    cpuTimes: number[] = [];
  const benchmarkButton = root.querySelector<HTMLButtonElement>('[data-studio-benchmark]');
  const benchmarkStatus = root.querySelector<HTMLElement>('[data-studio-benchmark-status]');
  const BENCHMARK_MS = 5000;
  const formatMs = (n: number) => n.toFixed(2) + 'ms';
  // 汇总主动测量期间的 CPU、帧率与可用 GPU 样本。
  const finishBenchmark = (aborted = false) => {
    if (!benchStart) return;
    const elapsed = performance.now() - benchStart;
    benchStart = 0;
    benchLast = 0;
    benchmarkButton && (benchmarkButton.disabled = false);
    if (!benchmarkStatus) return;
    if (aborted || !frameTimes.length) {
      benchmarkStatus.textContent = '采样已中断，请在可见 3D 页面重试';
      return;
    }
    const sorted = [...cpuTimes].sort((a, b) => a - b);
    const averageCPU = cpuTimes.reduce((a, b) => a + b, 0) / cpuTimes.length;
    const fps = (1000 * frameTimes.length) / Math.max(elapsed, 1);
    const p95 = sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1)];
    const result = gpuTimer.results();
    const gpu = result.supported
      ? result.disjoint
        ? 'GPU 计时无效（disjoint）'
        : result.timings.length
          ? `GPU 已完成样本 ${result.timings.length} · 均值 ${formatMs(result.timings.reduce((a, b) => a + b, 0) / result.timings.length)}${result.pending ? ' · 仍有待完成查询' : ''}`
          : 'GPU 查询暂未返回完整样本'
      : 'GPU 计时扩展不可用';
    benchmarkStatus.textContent = `测量 ${(elapsed / 1000).toFixed(1)}s · rAF ${fps.toFixed(1)} FPS · CPU 均值 ${formatMs(averageCPU)} / P95 ${formatMs(p95)} · ${gpu} · 模型下载+解析 ${formatMs(modelFetchAndParseMs)} · ${selectedQuality} / ${currentLOD} LOD`;
  };
  // 按画质创建阴影贴图；静态场景使用脏标记避免重复绘制阴影。
  const initializeShadow = () => {
    shadow?.dispose();
    shadow = undefined;
    try {
      shadow = createShadowMap(gl, qualityProfiles[selectedQuality].shadowSize);
    } catch (error) {
      console.warn('Studio shadow map disabled for current quality', error);
    }
    shadowDirty = true;
  };
  initializeShadow();
  const albedoTex = loadStudioTexture(gl, '/textures/studio/walnut-albedo.svg', () =>
    requestFrame()
  );
  const roughnessTex = loadStudioTexture(gl, '/textures/studio/walnut-roughness.svg', () =>
    requestFrame()
  );
  const fabricAlbedoTex = loadStudioTexture(gl, '/textures/studio/fabric-albedo.svg', () =>
    requestFrame()
  );
  const fabricRoughnessTex = loadStudioTexture(gl, '/textures/studio/fabric-roughness.svg', () =>
    requestFrame()
  );
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const narrow = window.matchMedia('(max-width: 760px)');
  const pins = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-studio-pin]'));
  const panels = Array.from(root.querySelectorAll<HTMLElement>('[data-studio-panel]'));
  let active: StudioZone | undefined;
  let current: Camera = { ...HOME, target: [...HOME.target] };
  let target: Camera = { ...HOME, target: [...HOME.target] };
  let in3d = !(reduced.matches || narrow.matches),
    frame = 0,
    width = 1,
    height = 1;
  let dragging = false,
    lastX = 0,
    lastY = 0;
  reset.disabled = false;
  view.disabled = false;
  if (benchmarkButton) benchmarkButton.disabled = false;

  // 渲染当前摄像机视角，并同步页面中的热点投影位置。
  function redraw() {
    if (!in3d) return;
    const b = basis(current),
      focal = 1 / Math.tan((40 * Math.PI) / 360),
      aspect = width / height;
    if (benchStart) gpuTimer.start();
    if (shadow && shadowDirty) {
      shadow.render(light, graphics.vao, graphics.count);
      shadowDirty = false;
    }
    gl.viewport(0, 0, canvasEl.width, canvasEl.height);
    gl.clearColor(0.045, 0.073, 0.122, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(graphics.program);
    gl.bindVertexArray(graphics.vao);
    gl.uniform3fv(uniforms.eye, new Float32Array(b.eye));
    gl.uniform3fv(uniforms.right, new Float32Array(b.right));
    gl.uniform3fv(uniforms.up, new Float32Array(b.up));
    gl.uniform3fv(uniforms.forward, new Float32Array(b.forward));
    gl.uniform1f(uniforms.focal, focal);
    gl.uniform1f(uniforms.aspect, aspect);
    gl.uniform3fv(uniforms.lightEye, light.eye);
    gl.uniform3fv(uniforms.lightRight, light.right);
    gl.uniform3fv(uniforms.lightUp, light.up);
    gl.uniform3fv(uniforms.lightForward, light.forward);
    gl.uniform1i(uniforms.hasShadow, shadow ? 1 : 0);
    const texel = 1 / (shadow?.size ?? 1024);
    gl.uniform2f(uniforms.shadowPixel, texel, texel);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, albedoTex);
    gl.uniform1i(uniforms.albedo, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, roughnessTex);
    gl.uniform1i(uniforms.roughness, 1);
    gl.uniform1i(uniforms.shadowMap, 2);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, shadow?.texture ?? null);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, fabricAlbedoTex);
    gl.uniform1i(uniforms.fabricAlbedo, 3);
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, fabricRoughnessTex);
    gl.uniform1i(uniforms.fabricRoughness, 4);
    gl.drawArrays(gl.TRIANGLES, 0, graphics.count);
    if (benchStart) {
      gpuTimer.stop();
      gpuTimer.poll();
    }
    for (const pin of pins) {
      const zone = STUDIO_ZONES.find((z) => z.id === pin.dataset.studioPin);
      if (!zone) continue;
      const v = sub(zone.pin, b.eye),
        depth = dot(v, b.forward);
      const x = width / 2 + (dot(v, b.right) * height * focal) / (2 * depth);
      const y = height / 2 - (dot(v, b.up) * height * focal) / (2 * depth);
      pin.hidden = depth <= 0.2 || x < -90 || x > width + 90 || y < -70 || y > height + 70;
      pin.style.left = `${x}px`;
      pin.style.top = `${y}px`;
    }
  }
  // 动画帧入口：更新摄像机、LOD、性能采样，并按需申请下一帧。
  function step(now: number) {
    frame = 0;
    if (benchStart) {
      if (document.hidden || !in3d) {
        finishBenchmark(true);
      } else if (benchLast && now > benchLast && now - benchLast < 300)
        frameTimes.push(now - benchLast);
      benchLast = now;
    }
    const cpuStart = performance.now();
    const speed = reduced.matches ? 1 : 0.14;
    let distance = 0;
    for (let i = 0; i < 3; i++) {
      const delta = target.target[i] - current.target[i];
      current.target[i] += delta * speed;
      distance += Math.abs(delta);
    }
    for (const key of ['azimuth', 'elevation', 'distance'] as const) {
      const delta = target[key] - current[key];
      current[key] += delta * speed;
      distance += Math.abs(delta);
    }
    // 使用滞回区间，避免在 LOD 切换阈值附近频繁上传缓冲。
    const nextLOD: Level =
      selectedQuality === 'low' ||
      (currentLOD === 'high' && current.distance > 14.0) ||
      (currentLOD === 'low' && current.distance > 12.8)
        ? 'low'
        : 'high';
    if (nextLOD !== currentLOD) {
      currentLOD = nextLOD;
      gl.bindBuffer(gl.ARRAY_BUFFER, graphics.buffer);
      gl.bufferData(gl.ARRAY_BUFFER, meshLevels[currentLOD], gl.STATIC_DRAW);
      graphics.count = meshLevels[currentLOD].length / 13;
      shadowDirty = true;
      if (runtimeStatus)
        runtimeStatus.textContent = `独立家具 ${loaded}/3 · LOD: ${currentLOD === 'high' ? '高' : '低'} · ${found.has('lamp:high') ? '吊灯已加载' : '吊灯使用回退'}`;
    }
    redraw();
    if (benchStart) {
      cpuTimes.push(performance.now() - cpuStart);
      if (performance.now() - benchStart >= BENCHMARK_MS) finishBenchmark();
      else requestFrame();
    }
    if (distance > 0.003) requestFrame();
  }
  function requestFrame() {
    if (in3d && !frame) frame = window.requestAnimationFrame(step);
  }
  function resize() {
    if (!in3d) return;
    const rect = stageEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    width = rect.width;
    height = rect.height;
    const scale = Math.min(
      window.devicePixelRatio || 1,
      qualityProfiles[selectedQuality].pixelRatio
    );
    const w = Math.round(width * scale),
      h = Math.round(height * scale);
    if (canvasEl.width !== w || canvasEl.height !== h) {
      canvasEl.width = w;
      canvasEl.height = h;
    }
    requestFrame();
  }
  function select(zone: StudioZone | undefined) {
    active = zone;
    target = zone
      ? {
          target: [...zone.focus],
          distance: zone.distance,
          azimuth: zone.azimuth,
          elevation: zone.elevation
        }
      : { ...HOME, target: [...HOME.target] };
    for (const pin of pins)
      pin.setAttribute('aria-pressed', String(pin.dataset.studioPin === zone?.id));
    for (const panel of panels) panel.hidden = panel.dataset.studioPanel !== zone?.id;
    detailsEl.hidden = !zone || !in3d;
    requestFrame();
  }
  function applyView() {
    stageEl.hidden = !in3d;
    fallbackEl.hidden = in3d;
    detailsEl.hidden = !in3d || !active;
    viewEl.textContent = in3d ? '切换 2D 模式' : '进入 3D 场景';
    if (in3d) resize();
  }
  pins.forEach((pin) =>
    pin.addEventListener('click', () =>
      select(STUDIO_ZONES.find((z) => z.id === pin.dataset.studioPin))
    )
  );
  root
    .querySelectorAll<HTMLButtonElement>('[data-studio-close]')
    .forEach((button) => button.addEventListener('click', () => select(undefined)));
  reset.addEventListener('click', () => select(undefined));
  benchmarkButton?.addEventListener('click', () => {
    if (!in3d || document.hidden) return;
    frameTimes.length = 0;
    cpuTimes.length = 0;
    gpuTimer.reset();
    benchStart = performance.now();
    benchLast = 0;
    benchmarkButton.disabled = true;
    if (benchmarkStatus) benchmarkStatus.textContent = '正在采集 5 秒动画帧间隔与 CPU 绘制耗时…';
    requestFrame();
  });
  quality?.addEventListener('change', () => {
    const next = quality.value;
    if (next !== 'low' && next !== 'balanced' && next !== 'high') return;
    selectedQuality = next;
    if (benchStart) finishBenchmark(true);
    gpuTimer.reset();
    initializeShadow();
    if (in3d) resize();
    requestFrame();
  });
  view.addEventListener('click', () => {
    if (benchStart) finishBenchmark(true);
    in3d = !in3d;
    applyView();
  });
  canvas.addEventListener('pointerdown', (event) => {
    dragging = true;
    lastX = event.clientX;
    lastY = event.clientY;
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!dragging) return;
    const dx = event.clientX - lastX,
      dy = event.clientY - lastY;
    target.azimuth = clamp(target.azimuth + dx * 0.004, -0.16, 0.88);
    target.elevation = clamp(target.elevation + dy * 0.003, 0.1, 0.59);
    lastX = event.clientX;
    lastY = event.clientY;
    requestFrame();
  });
  canvas.addEventListener('pointerup', () => {
    dragging = false;
  });
  canvas.addEventListener('pointercancel', () => {
    dragging = false;
  });
  canvas.addEventListener(
    'wheel',
    (event) => {
      if (!in3d) return;
      event.preventDefault();
      target.distance = clamp(target.distance + Math.sign(event.deltaY) * 0.52, 4.4, 15.8);
      requestFrame();
    },
    { passive: false }
  );
  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && active) select(undefined);
  };
  window.addEventListener('keydown', onKey);
  const observer = new ResizeObserver(resize);
  observer.observe(stage);
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    in3d = false;
    applyView();
    if (note) {
      note.hidden = false;
      note.textContent = 'WebGL 上下文中断，已切换到完整 2D 导航。';
    }
  });
  window.addEventListener(
    'pagehide',
    () => {
      if (benchStart) finishBenchmark(true);
      observer.disconnect();
      window.removeEventListener('keydown', onKey);
      if (frame) cancelAnimationFrame(frame);
      gpuTimer.dispose();
      gl.deleteBuffer(graphics.buffer);
      gl.deleteVertexArray(graphics.vao);
      gl.deleteProgram(graphics.program);
      shadow?.dispose();
      gl.deleteTexture(albedoTex);
      gl.deleteTexture(roughnessTex);
      gl.deleteTexture(fabricAlbedoTex);
      gl.deleteTexture(fabricRoughnessTex);
    },
    { once: true }
  );
  applyView();
}
