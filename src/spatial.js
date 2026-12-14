import { clamp, mod, step, ease } from "./model";
import { randomGenerator } from "./gravity";
const { sin, cos, PI, floor, abs } = Math,
  tau = PI * 2,
  rad = PI / 180;
const lerp = (a, b, f) => a + (b - a) * f;

// 相机和卡片分别旋转，面向镜头的卡片不跟随圆环侧翻。
export function orbit(s, { u, n, card, view, sign, ratio }) {
  const q = s.Motion === "Stepped" ? step(u * n, s) : ease(u, s) * n;
  const R = s.Radius * 10.8,
    width = s["Card size"] * 3.24;
  const [rx, ry, rz] = ["Rotate X", "Rotate Y", "Rotate Z"].map(
    (k) => s[k] * rad,
  );
  const distance = 120000 / s.Perspective;
  view(distance);
  const cards = [];
  for (let i = 0; i < n; i++) {
    const offset = mod(q - i + n / 2, n) - n / 2;
    if (s["Solo card"] && abs(offset) >= 0.6) continue;
    const a = ((offset * tau) / n) * sign,
      x = sin(a) * R,
      z = cos(a) * R;
    const y1 = sin(rx) * z,
      z1 = cos(rx) * z,
      x1 = x * cos(ry) - z1 * sin(ry);
    const depth = x * sin(ry) + z1 * cos(ry);
    cards.push({
      i,
      a,
      x: x1 * cos(rz) + y1 * sin(rz),
      y: y1 * cos(rz) - x1 * sin(rz),
      depth,
      offset,
    });
  }
  for (const c of cards.sort((a, b) => a.depth - b.depth)) {
    if (c.depth >= distance) continue;
    card(c.i, c.x, c.y, width, width / ratio(c.i), {
      z: c.depth,
      rx: s.Tilt * rad,
      ry: s.Facing === "Camera" ? 0 : -c.a,
      rz: s.Roll * rad,
      light: 1 - s["Depth fade"] * clamp((1 - c.depth / R) * 0.5),
      alpha: s["Solo card"] ? clamp((0.6 - abs(c.offset)) * 10) : 1,
    });
  }
}

// 波前按行、列、对角线或序号传播。侧面遮光后再切到背图。
export function ripple(s, { u, n, card, ratio, view }) {
  const cols = s.Columns,
    rows = Math.ceil(n / cols),
    w = s["Card size"],
    h = w / ratio(0);
  const q = u * s["Turns per loop"],
    beat = floor(q);
  view(1800);
  for (let j = 0; j < n; j++) {
    const col = j % cols,
      row = floor(j / cols);
    const order = {
      Index: j / Math.max(1, n - 1),
      Row: row / Math.max(1, rows - 1),
      Col: col / Math.max(1, cols - 1),
      Diagonal: (row + col) / Math.max(1, rows + cols - 2),
    }[s.Wave];
    const time = q - order * s.Stagger;
    const f = ease(mod(time) / (1 - s.Hold), s);
    const side = f > 0.5,
      angle = (f - (side ? 1 : 0)) * PI;
    const i = j + mod(floor(time) + Number(side), 2) * n;
    const edge = sin(f * PI);
    card(
      i,
      (col - (cols - 1) / 2) * (w + s["Gap X"]),
      (row - (rows - 1) / 2) * (h + s["Gap Y"]),
      w,
      h,
      {
        z: edge * s.Lift * w,
        rx: s["Flip axis"] === "X" ? angle : 0,
        ry: s["Flip axis"] === "Y" ? angle : 0,
        light: 1 - s["Edge-on fade"] * edge ** 3,
      },
    );
  }
}

// 同一空间可以逐站停靠或绕中心环游。种子一的相对分布取自环游首帧测量。
const room = [
  [-0.9, -0.89, -0.95],
  [-1, 0.05, 0.2],
  [0.55, -0.85, -0.56],
  [-0.83, 0.92, 0.6],
  [-0.59, 0.57, -0.18],
  [0.23, -0.39, -0.8],
  [0.65, 0.24, 0.4],
  [0.38, -0.92, 0.35],
  [-0.03, -0.12, 0.9],
];
export function tour(s, { u, n, card, ratio, view, sign }) {
  const rand = randomGenerator(s.Seed),
    points = [];
  for (let i = 0; i < n; i++) {
    const [x, y, z] =
      s.Seed === 1 && room[i]
        ? room[i]
        : [rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1];
    points.push([
      x * s["Room width"],
      y * s["Room width"],
      (z * s["Room depth"]) / 2,
    ]);
  }
  const circle = s["Camera path"] === "Circle",
    stops = s["Stops (0 = every card)"] || n;
  const q = mod(u * sign) * stops,
    j = floor(q),
    f = step(q, s) - j,
    turn = sign * tau * ease(u, s);
  const a = points[floor((j * n) / stops)],
    b = points[floor((mod(j + 1, stops) * n) / stops)];
  const focus = a.map((v, k) => lerp(v, b[k], f)),
    lens = 100000 / s.Perspective;
  view(lens);
  const planes = points.map(([x, y, z], i) => {
    if (circle) {
      const d = s["Circle radius"] - z * cos(turn) - x * sin(turn);
      return {
        i,
        x: x * cos(turn) - z * sin(turn),
        y: y + s["Camera height"] * (1 - d / s["Circle radius"]),
        d,
      };
    }
    return {
      i,
      x: x - focus[0],
      y: y - focus[1],
      d: lens + focus[2] - z + sin(f * PI) * s["Pull back"],
    };
  });
  for (const { i, x, y, d } of planes.sort((a, b) => b.d - a.d)) {
    if (d < 40) continue;
    const w = s["Card size"];
    card(i, x, y, w, w / ratio(i), {
      z: lens - d,
      alpha: clamp((d - 40) / 100),
      light: 1 - clamp((d - lens) / 3000) * s["Depth fade"],
    });
  }
}
