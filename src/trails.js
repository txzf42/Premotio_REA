import { mod, clamp, step, ease } from "./model";
const { cos, sin, PI, hypot, floor } = Math,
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
function point(path, t) {
  const a = t * tau;
  if (path === "Eight" || path === "Figure eight")
    return [sin(a), -0.5 * sin(2 * a)];
  if (path === "Bow") return [sin(a), -sin(a) * (0.9 + 0.1 * cos(a)) * cos(a)];
  if (path === "Wander")
    return [
      0.7 * sin(2 * a) - 0.3 * sin(5 * a),
      -0.54 * sin(3 * a) + 0.35 * sin(2 * a),
    ];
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
  const pts = [point(path, 0)],
    dist = [0];
  for (let i = 1; i <= 512; i++) {
    const [x, y] = point(path, i / 512),
      [px, py] = pts[i - 1];
    pts.push([x, y]);
    dist.push(dist[i - 1] + hypot(x - px, y - py));
  }
  const result = Array.from({ length: n }, (_, j) => {
    const k = dist.findIndex((d) => d >= (j * dist[512]) / n),
      a = pts[k],
      b = pts[k + 1];
    return [...a, Math.atan2(b[1] - a[1], b[0] - a[0])];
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
  const path = sample(s.Path, n),
    planes = [];
  const type = Math.max(0, effects.indexOf(s.Effect));
  for (let i = 0; i < n; i++) {
    const age = mod(q - i, n),
      f = age / life;
    if (!ring && f >= 1) continue;
    const t = ((i + (ring ? q : 0)) * sign) / n;
    const [x, y, tangent] = ring
      ? [...point(s.Path, t), -tau * t - PI / 2]
      : path[mod(sign * i, n)];
    const distance = hypot(x * w + (s.Focus === "Centre" ? 0 : w), y * h);
    const size = ring
      ? (s["Far scale"] ?? 0.27) +
        ((s["Near scale"] ?? 1.23) - (s["Far scale"] ?? 0.27)) *
          clamp(1 - distance / (s["Focus reach"] ?? 500)) ** 1.3
      : 1 - (1 - s["Pop from"]) * (1 - clamp(age / 0.78)) ** 3;
    const exit = ring ? 0 : clamp((f - 0.7) / 0.3),
      enter = ring ? 0 : 1 - clamp(age / 0.85);
    const k = clamp((enter + exit) * (s["Effect amount"] ?? 100) * 0.01);
    const width = s["Card size"] * size * (type === 3 ? 1 - 0.65 * k : 1);
    const opts = {
      rz: s["Card rotation"] === "Tangent" ? tangent : 0,
      alpha: ring ? 1 : clamp(age / 0.45) * (1 - exit ** 2),
      blur: ring ? 0 : s["Birth blur"] * enter + (type === 4 ? k * 32 : 0),
      light: type === 3 ? 1 - k * 0.92 : 1,
      trail: [type, k, (s.Seed || 1) + i, exit],
    };
    planes.push({
      i,
      x: x * w,
      y: y * h + (ring ? 0 : s["Fall away"] * f ** 3),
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
