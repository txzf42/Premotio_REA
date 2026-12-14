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

// 停靠点使用与网格相同的七行七列坐标，飞行期间按卡片深度改变位移。
export function collage(s, { W, H, u, ratio, card, view }) {
  const route = s.route.length ? s.route : [24],
    q = u * route.length,
    j = floor(q),
    leg = clamp((mod(q) - s.Hold) / (1 - s.Hold)),
    t = ease(leg, s);
  const a = route[j],
    b = route[(j + 1) % route.length],
    wave = sin(leg * PI) ** 2;
  const x = (a % 7) + ((b % 7) - (a % 7)) * t,
    y = floor(a / 7) + (floor(b / 7) - floor(a / 7)) * t;
  const size = (Math.min(W / ratio(0), H) * s.Fill) / 100,
    zoom = 1 / (1 + (s["Pull back"] - 1) * wave);
  const rand = randomGenerator(s.Seed),
    cells = [];
  for (let k = 0; k < 49; k++) {
    const order = route.indexOf(k),
      i = order < 0 ? floor(rand() * 9) : order;
    const h = size * (order < 0 ? 0.54 + 0.36 * rand() : 1);
    cells.push({
      i,
      h,
      x: ((k % 7) - x) * (size * ratio(0) + (W * s.Gap) / 100),
      y: (floor(k / 7) - y) * (size + (H * s.Gap) / 100),
      z: (rand() - 0.5) * s["Depth in flight"] * 6 * wave,
      order,
    });
  }
  view(100000 / s.Perspective, [0, 0, 0], zoom);
  for (const c of cells.sort((a, b) => a.z - b.z)) {
    if (abs(c.x) * zoom > W + size || abs(c.y) * zoom > H + size) continue;
    card(c.i, c.x, c.y, c.h * ratio(c.i), c.h, { z: c.z });
  }
}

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
      const time = mod(u + rand()),
        share = s["Visible share"],
        f = ease(clamp(Math.min(time, share - time) * 9), s);
      boxes.push({ i: j, x, y, w: w * f, h: h * f, alpha: clamp(f) });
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
  for (const { i, a, x, y, z, depth } of planes.sort(
    (a, b) => a.depth - b.depth,
  )) {
    const w = s["Card size"];
    card(i, x, y, w, w / ratio(i), {
      z,
      rx: vertical ? -a : 0,
      ry: vertical ? 0 : -a,
      depth: s.Surface!=="Cylinder",
      mx: s["Mirror media"],
      light: 1 - s["Depth fade"] * clamp((1 - depth / r) / 2),
      curl: s.Surface === "Cylinder" ? [vertical ? 5 : 2, r, 0, 0] : null,
    });
  }
}
