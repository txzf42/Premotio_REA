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

// 从多次停靠和绕场时的视差估计横纵坐标。纵深按黄金分割步长逐层错开。
const walk = [
  [-0.887, -0.8628],
  [-0.9925, 0.0241],
  [-0.7427, 0.2491],
  [-0.834, 0.8756],
  [-0.5858, 0.6694],
  [-0.12, 0.8551],
  [0.0613, 0.6593],
  [0.312, 0.9942],
  [0.6484, 0.2536],
  [0.8245, -0.6004],
  [0.2491, -0.5974],
  [-0.0254, -0.1637],
];
const circleRoom = [
  [-0.8864, -0.8606],
  [-0.9957, 0.0245],
  [-0.7436, 0.2497],
  [-0.8285, 0.8684],
  [-0.5872, 0.6706],
  [0.0601, 0.659],
  [0.6484, 0.2536],
  [0.2451, -0.596],
  [-0.0281, -0.1646],
];
const farRoom = [
  [0.6737, -0.8842],
  [0.1428, -0.2335],
  [-0.3716, -0.75],
  [-0.7778, -0.5727],
  [-0.1151, -0.2136],
  [-0.7441, -0.2441],
  [-0.15, 0.0727],
  [-0.3346, 0.3849],
  [-0.3655, 0.8253],
  [0.1306, 0.1393],
  [0.438, 0.241],
  [0.8332, 0.459],
  [0.9927, 0.2538],
  [0.5224, -0.3974],
];
export function tour(s, { u, n, card, ratio, view, sign }) {
  const rand = randomGenerator(s.Seed),
    room =
      s.Seed === 1
        ? n === 9
          ? circleRoom
          : walk
        : s.Seed === 3
          ? farRoom
          : [],
    points = [];
  for (let i = 0; i < n; i++) {
    const [x, y] = room[i] || [rand() * 2 - 1, rand() * 2 - 1];
    const z = 2 * mod((i * (Math.sqrt(5) - 1)) / 2) - 1;
    points.push([
      x * s["Room width"],
      y * s["Room width"],
      (z * s["Room depth"]) / 2,
    ]);
  }
  const circle = s["Camera path"] === "Circle",
    stops = Math.min(n, s["Stops (0 = every card)"] || n);
  const q = mod(u * sign) * stops,
    j = floor(q),
    f = step(q, s) - j,
    turn = sign * tau * ease(u, s);
  // 站数指定沿素材顺序停靠的前几张，其余卡片仍留在景深中。
  const a = points[j],
    b = points[mod(j + 1, stops)];
  const focus = a.map((v, k) => lerp(v, b[k], f)),
    lens = 100000 / s.Perspective,
    radius = s["Circle radius"],
    height = s["Camera height"],
    distance = Math.hypot(radius, height);
  view(lens);
  const planes = points.map(([x, y, z], i) => {
    if (circle) {
      // 相机始终朝向房间中心。改变高度时俯角会同时影响纵向投影和远近大小。
      const depth = z * cos(turn) + x * sin(turn);
      return {
        i,
        x: x * cos(turn) - z * sin(turn),
        y: (y * radius + height * depth) / distance,
        d: distance - (depth * radius - height * y) / distance,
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
      // 镜头即将穿过卡片时先压暗近景，遮挡关系保持到临近裁切面。
      alpha: clamp((d - 40) / 40),
      light:
        clamp((d / lens - 0.04) / 0.4) *
        (1 - clamp((d - lens) / 3000) * s["Depth fade"]),
    });
  }
}
