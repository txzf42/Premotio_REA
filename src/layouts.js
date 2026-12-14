import { clamp, ease, mod, step } from "./model";
import { randomGenerator } from "./gravity";

const { sin, cos, PI, abs, floor } = Math,
  rad = PI / 180;

// 对两侧同时求位置，离开和进入画面的卡片共用一条飞行路径。
export function flyby(s, { u, n, sign, ratio, card, view }) {
  const q = step(u * n, s),
    angle = s["Path angle"] * rad,
    d = s["Camera distance"];
  view(d, [0, 0, 0], 100000 / (s.Perspective * d));
  for (const j of [floor(q), floor(q) + 1].sort(
    (a, b) => abs(b - q) - abs(a - q),
  )) {
    const x = (j - q) * sign,
      i = mod(j, n),
      w = s["Card size"];
    card(
      i,
      x * cos(angle) * s.Travel,
      x * sin(-angle) * s.Travel,
      w,
      w / ratio(i),
      {
        z: -abs(x) * s.Sink,
        ry: x * s.Yaw * rad,
        rz: x * s.Bank * rad,
        alpha: (1 - s["Fade out"] * abs(x)) * clamp((1 - abs(x)) * 12),
      },
    );
  }
}

// 拼贴以整列错行。由不同拉远程度下的卡片投影反推列偏移、素材序号与深度。
// 用户改种子时用稳定随机布局，停靠点的素材始终按自定义路径重新分配。
const collages = {
  7: {
    offsets: [0, -0.361, -0.276, 0, 0.177, 0.293, 0],
    cells: {
      4: [0, -0.229],
      5: [2, -0.415],
      9: [1, 0.064],
      10: [5, 0.375],
      11: [1, 0.5],
      12: [6, -0.106],
      15: [8, -0.208],
      16: [2, 0.146],
      17: [4, -0.273],
      18: [7, 0.29],
      19: [8, 0.226],
      22: [3, -0.192],
      23: [6, 0.208],
      24: [0, 0.021],
      25: [1, -0.436],
      30: [8, 0.458],
      31: [5, 0.396],
      32: [3, -0.312],
      37: [4, -0.399],
      38: [6, 0.354],
      43: [2, 0.082],
      44: [5, -0.022],
    },
  },
  3: {
    offsets: [0, -0.46, -0.381, 0, -0.69, -0.407, 0],
    cells: {
      10: [5, 0.163],
      11: [6, 0.1],
      12: [7, 0.05],
      16: [2, -0.284],
      17: [7, 0.352],
      18: [1, -0.464],
      19: [3, 0],
      22: [1, 0],
      23: [3, 0.297],
      24: [0, 0.396],
      25: [8, -0.499],
      26: [0, -0.193],
      29: [6, 0],
      30: [5, -0.328],
      31: [2, 0.31],
      32: [6, 0.34],
      39: [0, 0],
    },
  },
};
export function collage(s, { W, H, u, ratio, card, view }) {
  const route = s.route.length ? s.route : [24],
    q = u * route.length,
    j = floor(q),
    leg = clamp((mod(q) - s.Hold) / (1 - s.Hold)),
    t = ease(leg, s);
  const a = route[j],
    b = route[(j + 1) % route.length],
    wave = sin(leg * PI) ** 2;
  const rand = randomGenerator(s.Seed),
    layout = collages[s.Seed];
  const offsets =
    layout?.offsets || Array.from({ length: 7 }, () => rand() - 0.5);
  const row = (k) => floor(k / 7) + offsets[k % 7];
  const x = (a % 7) + ((b % 7) - (a % 7)) * t,
    y = row(a) + (row(b) - row(a)) * t;
  const size = (Math.min(W / ratio(0), H) * s.Fill) / 100,
    width = size * ratio(0),
    gap = (width * s.Gap) / 100,
    zoom = 1 / (1 + (s["Pull back"] - 1) * wave),
    cells = [];
  for (let k = 0; k < 49; k++) {
    const order = route.indexOf(k),
      [id, depth] = layout?.cells[k] || [
        floor(rand() * s.media.length),
        rand() - 0.5,
      ],
      i = order < 0 ? id : order;
    cells.push({
      i,
      x: ((k % 7) - x) * (width + gap),
      y: (row(k) - y) * (size + gap),
      z: depth * s["Depth in flight"] * 10 * wave,
    });
  }
  const lens = 100000 / s.Perspective;
  view(lens, [0, 0, 0], zoom);
  for (const c of cells.sort((a, b) => a.z - b.z)) {
    if (c.z >= lens) continue;
    const scale = zoom / (1 - c.z / lens);
    const w = Math.min(width, size * ratio(c.i));
    const h = w / ratio(c.i);
    if (
      (abs(c.x) - w / 2) * scale > W / 2 ||
      (abs(c.y) - h / 2) * scale > H / 2
    )
      continue;
    card(c.i, c.x, c.y, w, h, { z: c.z });
  }
}

// 跳动模式中每个格子独立错峰，部分格子在一轮内出现两次并换图。
// 相位按循环比例保存，改变镜头时长后仍保留入场、停留和退场的节奏。
const popRhythm = [
  [2, 0.304],
  [1, 0.998],
  [2, 0.376],
  [1, 0.526],
  [1, 0.987],
  [1, 0.806],
  [2, 0.453],
  [1, 0.758],
  [1, 0.839],
  [2, 0.206],
  [1, 0.326],
  [2, 0.087],
];
// 聚合模式有意从空场开始，结束前按相反次序散开。
export function mosaic(s, { W, H, u, card }) {
  const cols = s.Columns,
    rows = s["Rows (0 = auto)"] || Math.max(1, Math.round((cols * H) / W));
  const count = cols * rows,
    gap = Math.min(s.Gap, (W / (cols + 1)) * 0.95, (H / (rows + 1)) * 0.95);
  const dx = (W - gap) / cols,
    dy = (H - gap) / rows,
    w = dx - gap,
    h = dy - gap;
  const rand = randomGenerator(s.Seed),
    q = u * s.Rounds,
    beat = mod(q);
  const focus = u * count,
    phase = mod(focus),
    zoom = ease(clamp((Math.min(phase, 1 - phase) * 2) / (1 - s.Hold)), s);
  const boxes = [];
  for (let j = 0; j < count; j++) {
    const x = ((j % cols) - (cols - 1) / 2) * dx,
      y = (floor(j / cols) - (rows - 1) / 2) * dy;
    if (s.Mode === "Spotlight") {
      const active = j === floor(focus),
        f = active ? zoom : 0;
      boxes.push({
        i: j,
        x: x * (1 - f),
        y: y * (1 - f),
        w: w + (W - w) * f,
        h: h + (H - h) * f,
        light: active ? 1 : 1 - s.Dimming * zoom,
        f,
      });
    } else if (s.Mode === "Pop") {
      const [rounds, offset] = (s.Seed === 1 && popRhythm[j]) || [
        rand() < 0.5 ? 1 : 2,
        rand(),
      ];
      const time = mod(u * rounds + offset, rounds),
        phase = mod(time),
        share = s["Visible share"],
        f = ease(
          clamp(Math.min(phase, share - phase) / Math.max(0.001, share * 0.31)),
          s,
        );
      if (f <= 0) continue;
      const scale = 0.58 + 0.42 * f;
      boxes.push({
        i: j + floor(time) * count,
        x,
        y,
        w: w * scale,
        h: h * scale,
        alpha: clamp(f),
      });
    } else {
      const delay =
        (s.Order === "Random" ? rand() : j / Math.max(1, count - 1)) *
        s.Stagger;
      const f = ease(
        clamp(
          ((Math.min(beat, 1 - beat) * 2) / (1 - s.Hold) - delay) /
            Math.max(0.01, 1 - s.Stagger),
        ),
        s,
      );
      const drift = (1 - f) * s.Scatter;
      boxes.push({
        i: j + floor(q) * count,
        x: x + (rand() - 0.5) * W * drift,
        y: y + (rand() - 0.5) * H * drift,
        w: w * (0.45 + 0.55 * f),
        h: h * (0.45 + 0.55 * f),
        rz: (rand() - 0.5) * drift,
        alpha: f,
      });
    }
  }
  for (const b of boxes.sort((a, b) => (a.f || 0) - (b.f || 0)))
    card(b.i, b.x, b.y, b.w, b.h, b);
}

// 进出端沿相邻卡片的铰链翻折，中间各卡平移。偶数张时中心位于两张之间。
export function fold(s, { card, ratio, view, n, u }) {
  const vertical = ["Up", "Down"].includes(s.Direction),
    dir = ["Up", "Left"].includes(s.Direction) ? -1 : 1;
  const q = step(u * n, s),
    size = s["Card size"],
    half = (s.Visible - 1) / 2;
  view(1250);
  for (let j = 0; j <= s.Visible; j++) {
    const i = mod(floor(q) + j, n),
      p = j - mod(q) - half,
      fold = clamp(abs(p) - half);
    if (fold >= 1) continue;
    const a = (fold * PI) / 2,
      side = Math.sign(p) * -dir;
    const d =
      side *
      ((abs(p) - fold) * (size + s.Gap) +
        fold * (size * 0.5 + s.Gap) +
        size * (1 - cos(a)) * 0.5);
    const w = vertical ? size * ratio(i) : size;
    card(i, vertical ? 0 : d, vertical ? d : 0, w, w / ratio(i), {
      z: (-size * sin(a)) / 2,
      rx: vertical ? -side * a : 0,
      ry: vertical ? 0 : -side * a,
      light: 1 - s["Fold shade"] * sin(a),
      alpha: clamp((1 - fold) * 6),
    });
  }
}

// 环的平面、法线和观察方向使用同一组旋转。内侧观察时也以相机到切平面的距离判定背面。
export function ring(s, { u, n, sign, view, ratio, card }) {
  const vertical = s.Axis === "Vertical",
    r = s.Radius,
    camera = Math.max(1, s["Camera distance"]);
  const [rx, ry, rz] = [
    -s["Rotate X"] * rad,
    -s["Rotate Y"] * rad,
    s["Rotate Z"] * rad,
  ];
  view(camera, [rx, ry, rz], 100000 / (s.Perspective * camera));
  const q = s.Motion === "Stepped" ? step(u * n, s) : ease(u, s) * n;
  const drum = ["Ring 30", "Ring 31", "Ring 32"].includes(s.presetId);
  const planes = [];
  for (let i = 0; i < n; i++) {
    const offset = mod(q - i + n / 2, n) - n / 2;
    const a = ((offset * sign * 2 * PI) / n) * (vertical ? -1 : 1);
    const x = vertical ? 0 : sin(a) * r,
      y = vertical ? sin(a) * r : 0,
      z = cos(a) * r;
    const depth = x * sin(ry) + (y * sin(rx) + z * cos(rx)) * cos(ry);
    if (!s["Back faces"] && depth * camera <= r * r) continue;
    if (s["Solo card"] && abs(offset) >= 1) continue;
    planes.push({ i, a, x, y, z, depth });
  }
  // 密集滚筒的曲面互相搭接。按纸带顺序盖住前一张，不在经过正面时交换层级。
  const overlap = drum && s.Surface === "Cylinder" && vertical;
  if (!overlap) planes.sort((a, b) => a.depth - b.depth);
  for (const { i, a, x, y, z, depth } of planes) {
    const w = s["Card size"];
    const remaining = n % s.media.length;
    const index =
      drum && n > s.media.length && i >= n - remaining
        ? i + floor((s.media.length - remaining) / 2)
        : i;
    const fade = drum
      ? clamp((Math.acos(clamp(depth / r, -1, 1)) - 0.175) / 0.34)
      : clamp((1 - depth / r) / 2);
    card(index, x, y, w, w / ratio(index), {
      z,
      rx: vertical ? -a : 0,
      ry: vertical ? 0 : -a,
      depth: s.Surface !== "Cylinder",
      mx: s["Mirror media"],
      light: 1 - s["Depth fade"] * fade,
      curl: s.Surface === "Cylinder" ? [vertical ? 5 : 2, r, 0, 0] : null,
    });
  }
}
