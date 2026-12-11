// 将已校准的参考图片投影至以米为单位的场景表面。
// 初始摄像机位于原点并朝向 +Z，图像 Y 轴向下。
export const WIDTH = 1672,
  HEIGHT = 941,
  FOCAL = 1080;
const clamp = (n, a, b) => Math.max(a, Math.min(n, b));
const mix = (a, b, t) => a + (b - a) * t;
function surface(file, box) {
  const vertices = [];
  const [l, t, r, b] = box;
  function point([x, y, z]) {
    vertices.push(
      ((x - WIDTH / 2) * z) / FOCAL,
      ((y - HEIGHT / 2) * z) / FOCAL,
      z,
      (x - l) / (r - l),
      (y - t) / (b - t)
    );
  }
  function quad(a, b, c, d) {
    [a, b, c, a, c, d].forEach(point);
  }
  return { file, vertices, point, quad };
}
function grid(file, box, depth, step) {
  const s = surface(file, box);
  const [l, t, r, b] = box;
  for (let y = t; y < b; y += step)
    for (let x = l; x < r; x += step) {
      const right = Math.min(r, x + step),
        bottom = Math.min(b, y + step);
      const p = (u, v) => [u, v, depth(u, v)];
      s.quad(p(x, y), p(right, y), p(right, bottom), p(x, bottom));
    }
  return s;
}
function room(x, y) {
  // 计算视线与侧墙、后墙及地板的交点。
  const back = 6.4;
  const floor = (6.4 * 260) / Math.max(1, y - 443);
  const side =
    x < 836 ? (6.4 * 440) / Math.max(440, 836 - x) : (6.4 * 475) / Math.max(475, x - 836);
  return Math.min(back, floor, side);
}
function table(x, y) {
  const desktop = clamp(780 / Math.max(1, y - 416), 1.48, 2.7);
  const sofa = clamp(2.55 - (y - 585) * 0.002, 1.78, 2.6);
  return mix(desktop, sofa, clamp((x - 1340) / 130, 0, 1));
}
function mug() {
  const s = surface('cup', [1133, 660, 1278, 786]);
  // 使用椭圆轮廓描述圆形杯口与收窄的杯底。
  const at = (a, top) => {
    const radius = top ? 50.5 : 47;
    return [
      (top ? 1188 : 1186) + radius * Math.cos(a),
      (top ? 675 : 768) + (top ? 10.5 : 12) * Math.sin(a),
      2.22 - 0.104 * Math.sin(a)
    ];
  };
  for (let i = 0; i < 64; i++) {
    const a = (i * Math.PI) / 32,
      b = ((i + 1) * Math.PI) / 32;
    s.quad(at(a, true), at(b, true), at(b, false), at(a, false));
    s.point([1188, 675, 2.22]);
    s.point(at(a, true));
    s.point(at(b, true));
  }
  return s;
}
function cupHandle() {
  const handle = surface('handle', [1236, 686, 1278, 761]);
  // 从杯壁弯出陶瓷管构成把手，每个截面均具有深度。
  function ring(t, a) {
    const phase = Math.PI * t;
    const x = 1234 + 37 * Math.sin(phase),
      y = 723 - 29 * Math.cos(phase);
    const nx = 29 * Math.sin(phase),
      ny = -37 * Math.cos(phase),
      len = Math.hypot(nx, ny);
    return [
      x + ((5 * nx) / len) * Math.cos(a),
      y + ((5 * ny) / len) * Math.cos(a),
      2.22 + 0.014 * Math.sin(a)
    ];
  }
  for (let i = 0; i < 24; i++)
    for (let j = 0; j < 8; j++) {
      const a = (j * Math.PI) / 4,
        b = ((j + 1) * Math.PI) / 4;
      handle.quad(ring(i / 24, a), ring((i + 1) / 24, a), ring((i + 1) / 24, b), ring(i / 24, b));
    }
  return handle;
}
function architecturalDetails() {
  const timber = surface('far', [0, 0, WIDTH, HEIGHT]);
  // 挤出体正面、侧面和顶部共用对齐的图片 UV 坐标。
  function solid(l, t, r, b, back, front) {
    const a = [l, t, front],
      c = [r, t, front],
      d = [r, b, front],
      e = [l, b, front];
    timber.quad(a, c, d, e);
    for (const [one, two] of [
      [a, c],
      [c, d],
      [d, e],
      [e, a]
    ]) {
      const rear = (p) => [
        WIDTH / 2 + ((p[0] - WIDTH / 2) * front) / back,
        HEIGHT / 2 + ((p[1] - HEIGHT / 2) * front) / back,
        back
      ];
      timber.quad(one, two, rear(two), rear(one));
    }
  }
  solid(1104, 47, 1124, 372, 6.37, 6.16);
  solid(559, 479, 613, 494, 6.36, 5.99);
  const rim = surface('table', [438, 516, 1672, 941]);
  // 沿暴露的弧形边缘，从左后角延伸至前边。
  const edge = [
    [760, 695],
    [677, 715],
    [605, 746],
    [547, 787],
    [501, 840],
    [474, 897],
    [466, 941]
  ];
  for (let i = 1; i < edge.length; i++) {
    const top = ([x, y]) => [x, y, table(x, y)];
    const a = top(edge[i - 1]),
      b = top(edge[i]);
    // 在轮廓内侧采样不透明木材纹理，形成垂直边带。
    const face = [a, b, [b[0], b[1] + 12, b[2]], [a[0], a[1] + 12, a[2]]];
    const start = rim.vertices.length;
    rim.quad(...face);
    for (let k = start; k < rim.vertices.length; k += 5) {
      rim.vertices[k + 3] = (rim.vertices[k + 3] * 1234 + 42) / 1234;
    }
  }
  const lamp = grid('lamp-off', [351, 280, 670, 552], (x, y) => room(x, y) - 0.012, 20);
  rim.layer = 'edge';
  return [timber, rim, lamp];
}
export function buildRoom(walkMode = false, coarse = false) {
  return [
    grid('far', [0, 0, WIDTH, HEIGHT], room, coarse ? 112 : 32),
    grid(
      'seat',
      [447, 458, 765, 804],
      (x, y) => 3.45 + 0.22 * clamp((y - 600) / 180, 0, 1) + 0.1 * clamp((x - 560) / 150, 0, 1),
      coarse ? 55 : 16
    ),
    grid('table', [438, 516, 1672, 941], table, coarse ? 58 : 12),
    walkMode ? cupHandle() : grid('handle', [1236, 686, 1278, 761], () => 2.23, 12),
    mug(),
    ...(walkMode ? architecturalDetails() : [])
  ];
}
