import { mod, clamp, ease } from "./model";
const { cos, sin, PI, hypot } = Math,
  tau = PI * 2;
const effects = [
  "None",
  "RGB wave",
  "Blocks",
  "Shrink & dim",
  "Ghost",
  "Paper sheen",
  "Dust",
];
// 漫游路径上的位置按时间采样，保留起步停留和穿越中心时的加速。
// 控制点来自三种卡片数量下的预览，坐标以路径宽高的一半为单位。
const wander = [
  [0, 0, 0],
  [1 / 14, -0.165, -0.181],
  [3 / 24, -0.459, -0.251],
  [4 / 24, -0.672, -0.135],
  [3 / 14, -0.897, 0.089],
  [6 / 24, -0.871, 0.224],
  [7 / 24, -0.461, 0.344],
  [8 / 24, 0.162, 0.43],
  [9 / 24, 0.647, 0.405],
  [10 / 24, 0.883, 0.175],
  [11 / 24, 0.978, -0.167],
  [12 / 24, 0.922, -0.418],
  [13 / 24, 0.648, -0.517],
  [14 / 24, 0.217, -0.523],
  [15 / 24, -0.216, -0.416],
  [16 / 24, -0.65, -0.083],
  [17 / 24, -1.089, 0.365],
  [10 / 14, -1.15, 0.421],
  [17 / 22, -1.49, 0.6],
  [19 / 24, -1.535, 0.506],
  [18 / 22, -1.557, 0.313],
  [21 / 24, -1.403, -0.043],
  [22 / 24, -0.966, -0.064],
  [23 / 24, -0.38, -0.016],
  [1, 0, 0],
];
function wandering(t) {
  const i = wander.findIndex((p) => p[0] > mod(t));
  const a = wander[i - 1],
    b = wander[i],
    span = b[0] - a[0],
    f = (mod(t) - a[0]) / span;
  return [1, 2].map((axis) => {
    const slope = (j) =>
      j === 0 || j === wander.length - 1
        ? 0
        : (wander[j + 1][axis] - wander[j - 1][axis]) /
          (wander[j + 1][0] - wander[j - 1][0]);
    return (
      a[axis] +
      (b[axis] - a[axis]) * f * f * (3 - 2 * f) +
      f * (1 - f) * span * ((1 - f) * slope(i - 1) - f * slope(i))
    );
  });
}
function point(path, t) {
  const a = t * tau;
  // 两种八字的中轴对称，弓形的两翼更窄。在拐点处保持切线连续。
  if (path === "Eight")
    return [
      0.956 * sin(a) - 0.033 * sin(3 * a) + 0.011 * sin(5 * a),
      -0.517 * sin(2 * a) + 0.034 * sin(6 * a),
    ];
  if (path === "Figure eight") return [sin(a), -0.5 * sin(2 * a)];
  if (path === "Bow")
    return [
      0.854 * sin(a) - 0.113 * sin(3 * a) + 0.033 * sin(5 * a),
      -0.472 * sin(2 * a) + 0.029 * sin(6 * a),
    ];
  if (path === "Wander") return wandering(t);
  if (path === "Wave") return [2 * mod(t) - 1, sin(2 * a)];
  if (path === "Heart")
    return [
      sin(a) ** 3,
      (-13 * cos(a) + 5 * cos(2 * a) + 2 * cos(3 * a) + cos(4 * a)) / 17,
    ];
  return [cos(a), -sin(a)];
}
// 按弧长放置轨迹上的出生点，避免靠近拐点时缩成一团。
const paths = new Map();
function sample(path, n) {
  const key = path + n;
  if (paths.has(key)) return paths.get(key);
  if (["Wander", "Eight", "Bow"].includes(path)) {
    const result = Array.from({ length: n }, (_, i) => {
      const [x, y] = point(path, i / n),
        [xx, yy] = point(path, i / n + 0.001);
      return [x, y, Math.atan2(yy - y, xx - x)];
    });
    paths.set(key, result);
    return result;
  }
  const pts = [point(path, 0)],
    dist = [0];
  for (let i = 1; i <= 512; i++) {
    // 波形是开曲线，采样到右端后直接结束。把回到左端的跳变算入弧长
    // 会使末尾的多个点都指向最后一个采样，且没有下一个点可供计算切线。
    const [x, y] = path === "Wave" && i === 512 ? [1, 0] : point(path, i / 512),
      [px, py] = pts[i - 1];
    pts.push([x, y]);
    dist.push(dist[i - 1] + hypot(x - px, y - py));
  }
  const result = Array.from({ length: n }, (_, j) => {
    const length = (j * dist[512]) / n,
      k = Math.max(
        1,
        dist.findIndex((d) => d >= length),
      ),
      a = pts[k - 1],
      b = pts[k],
      f = (length - dist[k - 1]) / (dist[k] - dist[k - 1]),
      dx = b[0] - a[0],
      dy = b[1] - a[1];
    return [a[0] + f * dx, a[1] + f * dy, Math.atan2(dy, dx)];
  });
  paths.set(key, result);
  return result;
}
export function trail(s, { W, H, u, n, ratio, sign, card, view }) {
  view(1000, [0, 0, (s["Path tilt"] * PI) / 180]);
  const ring = s.Mode === "Ring",
    q = ease(u, s) * n,
    life = s["Time on screen"] * n;
  const w = (W * s["Path width"]) / 200,
    h = (H * s["Path height"]) / 200;
  const path = ring ? null : sample(s.Path, n),
    planes = [];
  // 聚焦点沿反方向绕场，卡片经过时逐渐放大。
  const heading = (q / n) * tau * sign;
  const fx = s.Focus === "Centre" ? 0 : -cos(heading) * w;
  const fy = s.Focus === "Centre" ? 0 : -sin(heading) * h;
  const type = Math.max(0, effects.indexOf(s.Effect));
  for (let i = 0; i < n; i++) {
    const age = mod(q - i, n),
      f = age / life;
    if (!ring && f >= 1) continue;
    const t = ((i + (ring ? q : 0)) * sign) / n;
    const [x, y, tangent] = ring
      ? [...point(s.Path, t), -tau * t - PI / 2]
      : path[mod(sign * i, n)];
    const distance = hypot(x * w - fx, y * h - fy);
    const size = ring
      ? (s["Far scale"] ?? 0.27) +
        ((s["Near scale"] ?? 1.23) - (s["Far scale"] ?? 0.27)) *
          clamp(1 - distance / (s["Focus reach"] ?? 500))
      : 1 - (1 - s["Pop from"]) * (1 - clamp(age / 0.55)) ** 3;
    const exit = ring ? 0 : clamp((f - 0.75) / 0.25),
      enter = ring ? 0 : 1 - clamp(age / 0.46);
    const k = clamp(
      (type === 3 && !ring ? f : enter + exit) *
        (s["Effect amount"] ?? 100) *
        0.01,
    );
    const width = s["Card size"] * size * (type === 3 ? 1 - 0.5 * k : 1);
    const opts = {
      rz: s["Card rotation"] === "Tangent" ? tangent : 0,
      alpha: ring ? 1 : clamp(age / 0.4) * (1 - exit ** 2),
      blur: ring ? 0 : s["Birth blur"] * enter + (type === 4 ? k * 32 : 0),
      light: type === 3 ? 1 - k ** 2 : 1,
      trail: [type, k, (s.Seed || 1) + i, exit],
    };
    planes.push({
      i,
      x: x * w,
      y: y * h + (ring ? 0 : s["Fall away"] * exit ** 2),
      width,
      opts,
      z: ring ? -distance : -age,
    });
  }
  for (const { i, x, y, width, opts } of planes.sort(
    (a, b) => a.z - b.z || a.i - b.i,
  )) {
    const h = width / ratio(i);
    if (type === 4)
      for (let j = 3; j > 0; j--)
        card(i, x + j * 12, y - j * 8, width, h, {
          ...opts,
          alpha: opts.alpha * opts.trail[1] * 0.28,
        });
    card(i, x, y, width, h, opts);
  }
}
