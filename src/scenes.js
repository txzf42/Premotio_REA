import { clamp, mod, step, ease } from "./model";
import { randomGenerator } from "./gravity";
const { cos, sin, abs, sqrt, floor, PI, hypot } = Math,
  tau = 2 * PI,
  rad = PI / 180;
const mix = (a, b, t) => a + (b - a) * t;
const rotate = (x, y, a) => [x * cos(a) - y * sin(a), x * sin(a) + y * cos(a)];
const byDepth = (a, b) => a.z - b.z || a.i - b.i;

// 空间分布的横纵坐标由不同帧的海报中心和投影宽度反推，缺测位置由固定种子补全。
const fieldStart = [
  [-0.9943, 0.5855],
  [-0.7347, 0.1384],
  [0.1617, -0.2915],
  [0.3478, 0.1561],
  [0.2294, 0.5491],
  [-0.8172, -0.8194],
  [-0.2432, -0.4827],
  [0.3738, -0.6431],
];
// 卡片密度不同，后续的空间位置也不同。
const fieldPositions = [
  {
    8: [0.66, 0.404],
    9: [0.834, -0.176],
    10: [-0.139, 0.347],
    11: [-0.813, -0.537],
  },
  {
    8: [0.289, -0.182],
    10: [0.649, 0.384],
    11: [-0.817, -0.587],
    12: [0.815, -0.146],
    13: [-0.108, 0.322],
    14: [-0.75, 0.371],
    15: [-0.516, 0.33],
    16: [-0.504, 0.664],
    17: [-0.356, -0.652],
    18: [-0.175, 0.09],
    19: [0.489, -0.538],
    20: [0.115, 0.267],
    21: [-0.234, 0.595],
    23: [-0.26, -0.93],
    25: [-0.677, 0.996],
    26: [-0.574, -0.989],
    28: [0.754, 0.861],
    29: [-0.517, -0.472],
    31: [0.587, -0.161],
    32: [0.202, -0.476],
    33: [-0.592, 0.498],
    34: [-0.675, -0.588],
    35: [-0.348, 0.126],
    36: [-0.235, -0.141],
    37: [0.076, 0.975],
  },
  {
    8: [-0.778, 0.555],
    9: [0.66, 0.404],
    10: [0.832, -0.175],
    11: [-0.137, 0.344],
    12: [-0.814, -0.541],
    13: [-0.538, 0.358],
    14: [-0.519, 0.672],
    15: [-0.373, -0.66],
    16: [-0.202, 0.12],
    17: [0.144, 0.291],
  },
  {
    8: [0.288, -0.181],
    10: [0.67, 0.397],
    11: [-0.836, -0.601],
    12: [0.809, -0.145],
    13: [-0.108, 0.322],
    15: [-0.484, -0.048],
    16: [-0.523, 0.335],
    18: [-0.357, -0.653],
    19: [-0.175, 0.09],
    21: [0.115, 0.268],
    35: [-0.673, -0.586],
    36: [-0.345, 0.125],
    37: [-0.233, -0.14],
    39: [0.311, -0.353],
    44: [0.42, -0.072],
    48: [-0.443, -0.158],
    17: [-0.504, 0.664],
    20: [0.489, -0.538],
    22: [-0.234, 0.595],
  },
  {
    9: [0.663, 0.409],
    10: [-0.843, -0.617],
    11: [0.83, -0.18],
    12: [-0.143, 0.35],
    13: [-0.545, 0.366],
    14: [-0.525, 0.679],
    15: [-0.381, -0.664],
    16: [-0.207, 0.126],
    17: [0.15, 0.296],
    18: [-0.264, 0.616],
    19: [0.357, 0.965],
    20: [-0.292, -0.942],
    21: [-0.849, 0.975],
    23: [0.791, 0.139],
    8: [-0.778, 0.555],
  },
];
function field(s, { card, view, u, n, sign, ratio }) {
  const length = Math.max(1, s["Tunnel end"] - s["Tunnel start"]),
    steps = s["Steps per pass"];
  const q = (sign * step(u * steps, s)) / steps,
    lens = 100000 / s.Perspective;
  view(lens);
  const rand = randomGenerator(71),
    planes = [];
  for (let i = 0; i < n; i++) {
    const [x, y] = fieldStart[i] ||
      fieldPositions[Number(s.presetId.slice(-2)) - 1]?.[i] || [
        2 * rand() - 1,
        2 * rand() - 1,
      ];
    const t = mod((i + 0.5) / n + q),
      d = s["Camera position"] - s["Tunnel start"] - length * t;
    if (d > 12)
      planes.push({ i, x: x * s.Spread, y: y * s.Spread, z: lens - d, t });
  }
  for (const { i, x, y, z, t } of planes.sort(byDepth)) {
    const w = s["Card size"];
    card(i, x, y, w, w / ratio(i), {
      z,
      alpha: clamp(t * 60) * clamp((1 - t) * 60),
      light: 1 - s["Distance fade"] * (1 - t),
    });
  }
}
function focusPath(name, u, s) {
  const legs = {
    Rhombus: 4,
    Circle: 4,
    Sweep: 2,
    Eight: 4,
    Bow: 2,
    Sway: 2,
    Wander: 6,
  }[name];
  const f = step(u * legs, s) / legs,
    a = f * tau;
  if (name === "Rhombus") {
    const p = [
        [0, -1],
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1],
      ],
      k = mod(f * 4, 4),
      i = floor(k);
    return p[i].map((v, j) => mix(v, p[i + 1][j], mod(k)));
  }
  if (name === "Sweep") return [-cos(a), 0];
  if (name === "Eight") return [sin(a), sin(a * 2) * 0.6];
  if (name === "Bow") return [sin(a), 0.55 * cos(2 * a)];
  if (name === "Sway") return [-cos(a), sin(2 * a) * 0.3];
  if (name === "Wander")
    return [sin(a + 0.35) + 0.25 * sin(3 * a), cos(2 * a) * 0.68];
  return [sin(a), -cos(a)];
}
function proximity(s, { u, n, W, H, card, ratio }) {
  const [ax, ay] = focusPath(s["Focus route"], u, s),
    moving = s["Pan range"] * 5.4;
  const rand = randomGenerator(19),
    cols = Math.ceil(sqrt(n)),
    rows = Math.ceil(n / cols);
  const dx = 3300 / cols,
    dy = 3300 / rows,
    planes = [];
  const build = s["Build in / out"] ? clamp(Math.min(u, 1 - u) * 6) : 1;
  for (let i = 0; i < n; i++) {
    const x =
      mod(((i % cols) + 0.5 + rand() - 0.5) * dx - ax * moving, 3300) - 1650;
    const y = mod((floor(i / cols) + rand()) * dy - ay * moving, 3300) - 1650;
    const d = hypot(x, y),
      f = clamp(1 - d / (10.8 * s["Focus reach"]));
    const gain = mix(1, 0.4 + rand(), s["Size mix"]);
    const size =
      mix(s["Far size"] * 0.5, s["Focus size"], f * f * (3 - 2 * f)) *
      5.4 *
      gain *
      clamp(2 * build - rand());
    const rz = s["Random tilt"] * (rand() * 2 - 1) * rad;
    if (!size || abs(x) > W / 2 + size || abs(y) > H / 2 + size) continue;
    planes.push({ i, x, y, size, rz, z: -d });
  }
  for (const { i, x, y, size, rz, z } of planes.sort(byDepth)) {
    const aspect = s["Media fit"] === "Fit" ? ratio(i) : 1,
      w = size * Math.min(1, aspect);
    card(i, x, y, w, w / aspect, {
      rz,
      alpha: 1 - s.Atmosphere * clamp(-z / 600),
    });
  }
}
// 等面积纬带与黄金角排布。球面上的尺寸独立于透视，贴近镜头时仍能看到邻近卡片。
function globe(s, { u, n, card, ratio, sign, view }) {
  const r = s.Radius,
    lens = 100000 / s.Perspective,
    D = s["Camera distance"],
    stops = s.Motion === "Stepped";
  const beats = stops ? s.Stops : s["Steps per turn"],
    fraction = mod(u * beats),
    eased = ease(fraction / (1 - s.Hold), s),
    // 指数曲线在端点有很小的残差，重新归一化以免近景在循环处跳动。
    f =
      (floor(u * beats) +
        (s.Ease === "expo.inOut"
          ? clamp(((eased - 1 / 2048) * 1024) / 1023)
          : eased)) /
      beats;
  const a = sign * f * tau,
    axis = s["Spin axis"],
    gold = PI * (3 - sqrt(5));
  const planes = [];
  view(lens);
  // 分段镜头把目标卡片的法线转到观察轴，跨越正负半圈时取短弧。
  // 黄金分割步长若在停靠完成前回到起点，改为沿纬带逐张移动。
  const stride = floor((n * (sqrt(5) - 1)) / 2);
  const repeats = Array.from(
    { length: beats - 1 },
    (_, j) => ((j + 1) * stride) % n,
  ).includes(0);
  const stop = f * beats,
    base = floor(stop),
    inside = D < r ? -1 : 1,
    index = (j) => mod(mod(j, beats) * sign * (repeats ? -1 : stride), n);
  const yaw = (j) => (inside * PI) / 2 - index(j) * gold,
    tilt = (j) => inside * Math.asin(((index(j) + 0.5) * 2) / n - 1);
  const incline = mix(tilt(base), tilt(base + 1), mod(stop));
  const heading =
    yaw(base) + (mod(yaw(base + 1) - yaw(base) + PI, tau) - PI) * mod(stop);
  for (let i = 0; i < n; i++) {
    let y = ((i + 0.5) * 2) / n - 1,
      b = sqrt(1 - y * y),
      x = cos(i * gold) * b,
      z = sin(i * gold) * b;
    if (stops || axis === "Y") [x, z] = rotate(x, z, stops ? heading : -a);
    if (stops || axis === "X") [y, z] = rotate(y, z, stops ? incline : a);
    if (!stops && axis === "Z") [x, y] = rotate(x, y, a);
    [y, z] = rotate(y, z, -s["Rotate X"] * rad);
    [x, z] = rotate(x, z, s["Rotate Y"] * rad);
    [x, y] = rotate(x, y, -s["Rotate Z"] * rad);
    const d = D - z * r,
      back = z * D < r,
      radial = s.Facing === "Radial";
    if (d <= 1 || (radial && back && !s["Back faces"])) continue;
    const w = (mix(s["Back size"], s["Front size"], (1 + z) / 2) * d) / lens;
    // 径向卡片跟随球体一起俯仰，保留原先沿纬线的切向。
    let roll = 0;
    if (radial && stops) {
      const [tx, tz] = rotate(sin(i * gold), -cos(i * gold), heading);
      const [ty, depth] = rotate(0, tz, incline);
      roll = Math.atan2(
        -tx * x * y + ty * (1 - y * y) - depth * z * y,
        tx * z - depth * x,
      );
    }
    planes.push({ i, x, y, z, d, back, radial, w, roll });
  }
  for (const { i, x, y, z, d, w, back, radial, roll } of planes.sort(byDepth)) {
    card(i, x * r, y * r, w, w / ratio(i), {
      z: lens - d,
      roll,
      rx: radial ? -Math.asin(clamp(y, -1, 1)) : 0,
      ry: radial ? -Math.atan2(x, z) : 0,
      mx: back && s["Mirror media"],
      alpha: clamp(d / 15),
      light: 1 - (s["Depth fade"] * (1 - z)) / 2,
    });
  }
}
function spiral(s, { u, n, card, ratio, sign, view }) {
  const lens = 100000 / s.Perspective,
    D = s["Camera distance"],
    steps = s["Steps per turn"];
  const q = (sign * step(u * steps, s)) / steps,
    top = s.View === "Top",
    radial = s.Facing === "Radial";
  view(lens);
  const planes = [];
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n,
      a = (t * s.Coils - q) * tau,
      r = s.Radius * (1 + s.Wobble * 0.2 * sin(a * 3 + i));
    const x = r * cos(a),
      y = (0.5 - t) * s.Height,
      z = r * sin(a);
    planes.push({ i, a, x, y: top ? z : y, z: top ? -y : z });
  }
  for (const { i, a, x, y, z } of planes.sort(byDepth)) {
    const d = D - z,
      w = s["Card size"];
    if (d < 10) continue;
    card(i, x, y, w, w / ratio(i), {
      z: lens - d,
      rx: radial && top ? -PI / 2 : 0,
      ry: radial && !top ? a - PI / 2 : 0,
      rz: radial && top ? PI / 2 + a : 0,
      mx: top ? !s["Mirror media"] : s["Mirror media"] && sin(a) * D < s.Radius,
      light:
        1 - s["Depth fade"] * clamp(0.5 - z / (top ? s.Height : 2 * s.Radius)),
    });
  }
}
function rings(s, { u, sign, ratio, card, view }) {
  const D = s["Camera distance"],
    turn = sign * step(u * s["Laps per loop"], s) * tau;
  view(D, [-s.Pitch * rad, s.Yaw * rad, 0], 100 / s.Perspective);
  const radii = Array.from(
    { length: s.Rings },
    (_, j) => s["Inner radius"] + j * s["Ring gap"],
  );
  const total = radii.reduce((a, b) => a + b, 0);
  let offset = 0,
    weight = 0;
  for (const [j, r] of radii.entries()) {
    weight += r;
    const count = Math.round((s.Cards * weight) / total) - offset;
    const tilt = s["Ring tip"] * rad * j;
    for (let i = 0; i < count; i++) {
      const a =
        (tau * i) / count + turn * (s["Counter-spin"] && j % 2 ? -1 : 1);
      const x = r * sin(a),
        y = -r * cos(a),
        w = s["Card size"],
        k = offset + i;
      card(k, x * cos(tilt), y, w, w / ratio(k), {
        z: x * sin(tilt) - j * s["Depth gap"],
        ry: tilt,
        rz: s["Card rotation"] === "Radial" ? a : 0,
        depth: true,
        light: 1 - (s["Depth fade"] * j) / Math.max(1, s.Rings - 1),
      });
    }
    offset += count;
  }
}
export const scenes = {
  Paper: sheets,
  Hole: sheets,
  Juggle: juggle,
  Twist: twist,
  Field: field,
  Proximity: proximity,
  Globe: globe,
  Spiral: spiral,
  Rings: rings,
};

// 卷曲、摆动和风向共享每张纸的飞行相位。重置时间轴时不依赖上一帧。
function sheets(s, { u, n, sign, card, view, ratio, W, H }) {
  const hole = s.name === "Hole",
    count = hole ? n : s["Sheets in the air"],
    rand = randomGenerator(s.Seed);
  const lens = hole ? 1000 : (s.Distance * 100) / s.Perspective,
    planes = [];
  const f = ease(u, s),
    time = hole ? (s.Way === "Out" ? f : 1 - f) : f * s.Passes;
  view(lens);
  for (let i = 0; i < count; i++) {
    const a = tau * rand(),
      b = rand() * tau,
      spin = 2 * rand() - 1;
    const t = mod(time + (i + rand() * 0.6) / count),
      k = hole
        ? (s.Way === "Out" ? t : mod(t + (s.Flight * s.Cycles) / s.Duration)) /
          Math.min(1, (s.Cycles * s.Flight) / s.Duration)
        : t;
    const w = hole ? s["Card size"] : s["Sheet size"];
    const sway = sin(3 * tau * k + a),
      flap = sin(b + tau * 2 * k);
    let x, y, z;
    if (hole) {
      if (k > 1) continue;
      const r = 19.8 * s.Ring * (1 + 0.24 * flap),
        angle = (tau * i * 7) / count + 0.28 * sin(a + k * 3);
      x = r * cos(angle);
      y = r * sin(angle);
      z = lens - (1.12 - k) * (2450 + 36 * s.Lens);
    } else {
      const lateral = (rand() - 0.5) * W * s.Spread * 0.017;
      x =
        lateral +
        s.Wind * 9 * (t - 0.5) +
        s.Gusts * 2 * sin(t * tau + b) +
        s.Turbulence * 1.8 * sway;
      y =
        (rand() - 0.5) * H * s.Spread * 0.016 +
        s.Turbulence * 2 * cos(b + t * tau * 3);
      z = lens * 0.52 - (1 - t) * s["Flight depth"];
    }
    const bend = b + k * tau * (2 + spin) + s.Flutter * 0.018 * sway;
    planes.push({ i, x, y, z, w, k, bend, a, spin, flap });
  }
  for (const { i, x, y, z, w, k, bend, a, spin, flap } of planes.sort(
    byDepth,
  )) {
    card(i, x, y, w, w / ratio(i), {
      z,
      rx: 0.7 * sin(bend),
      ry: 0.9 * cos(a + bend * 0.6),
      rz: a + spin * k * 5,
      curl: [6, bend, s.Curl * 0.01, s.Shade],
      light: 1 - s.Shade * (0.5 - 0.5 * flap),
      alpha: clamp(k * 9) * clamp((1 - k) * 12),
    });
  }
}
function twist(s, { card, view, n, ratio, u, H, sign }) {
  const w = s["Card size"],
    lean = s.Lean * rad,
    progress = ease(u, s) * sign;
  const sizes = Array.from({ length: n }, (_, i) => w / ratio(-i)),
    stride = sizes.map((v) => v * cos(lean) + s.Gap);
  const length = stride.reduce((a, b) => a + b),
    spin = tau * s.Turns * progress;
  view((s.Distance * 100) / s.Perspective, [
    -s["Rotate X"] * rad,
    0,
    s["Rotate Z"] * rad,
  ]);
  // 以整条纸带的弧长定位，越界补回整张，保留不同素材各自的长宽比。
  let y = -mod(progress * s.Rise) * length - stride[0] / 2;
  y += floor((-H - y) / length) * length;
  for (let j = 0; y < H; j++) {
    const i = mod(-j, n),
      h = sizes[j % n],
      center = y + stride[j % n] / 2;
    y += stride[j % n];
    if (abs(center) > H + h) continue;
    card(i, 0, center, w, h, {
      rx: -lean,
      depth: true,
      curl: [7, spin, (s.Twist * rad) / H, s.Shade],
    });
  }
}
function juggle(s, { card, ratio, n, u, W, H }) {
  const C = s["Card size"];
  if (s.Mode === "Places") {
    const q = step(u * n, s),
      base = floor(q),
      f = mod(q);
    const coords = {
      Triangle: [
        [-0.16, 0.26, 0.75],
        [0.14, 0, 1],
        [-0.2, -0.23, 0.6],
      ],
      Diagonal: [
        [-0.26, 0.24, 0.65],
        [0, 0, 1],
        [0.26, -0.24, 0.65],
      ],
      Row: [
        [-0.31, 0, 0.6],
        [0, 0, 1],
        [0.31, 0, 0.6],
      ],
    }[s.Places];
    const points = [
      coords[0].slice(0, 2).concat(0),
      ...coords,
      coords[2].slice(0, 2).concat(0),
    ];
    const cards = [];
    for (let j = 0; j < 4; j++) {
      const [x, y, scale] = points[j + 1].map((v, k) =>
        mix(v, points[j][k], f),
      );
      cards.push({ i: mod(base + j, n), x: x * W, y: y * H, z: scale });
    }
    for (const { i, x, y, z } of cards.sort(byDepth))
      card(i, x, y, C * z, (C * z) / ratio(i));
    return;
  }
  // 种子一的横向落点、漂移、尺寸偏差和自旋由多个采样时刻拟合。
  const launch = [
    [-0.82, -0.007, -0.364, -0.092],
    [0.242, -0.032, -0.961, -0.94],
    [0.91, 0.108, -0.61, -0.28],
    [-0.322, -0.213, 0.98, 0.04],
    [0.975, 0.178, 0.665, -0.26],
    [-0.397, -0.067, 0.24, -0.96],
    [0.427, -0.243, 0.011, 0.37],
    [0.897, 0.247, 0.041, -0.04],
    [-0.489, 0.004, -0.27, 0.56],
    [0.645, -0.031, -0.805, 0.5],
  ];
  const rand = randomGenerator(s.Seed),
    cards = [];
  for (let i = 0; i < n; i++) {
    const k =
        mod(ease(u, s) - (s["All at once"] ? 0 : i / n)) / s["Time in the air"],
      p = 2 * k - 1;
    const [center, drift, variation, tilt] =
      s.Seed === 1 && launch[i]
        ? launch[i]
        : [
            rand() * 2 - 1,
            (rand() - 0.5) * 0.5,
            rand() * 2 - 1,
            rand() * 2 - 1,
          ];
    if (k > 1) continue;
    const w = C * (1 + variation * s["Size variation"]),
      x = W * 0.005 * s.Spread * (center + p * drift);
    const y0 = H * (0.5 - s["Throw height"] * 0.01);
    const t = p * p,
      fall = t * (0.5 + t * (0.91 - 0.41 * t));
    const y = mix(y0, H * 0.5 + (w / ratio(i)) * 0.5, fall);
    cards.push({ i, x, y, w, z: -k, rz: p * s.Spin * rad * tilt });
  }
  for (const { i, x, y, w, z, rz } of cards.sort(byDepth))
    card(i, x, y, w, w / ratio(i), {
      rz,
      alpha: clamp(-z * 80) * clamp((1 + z) * 80),
    });
}

// 由相机停靠与移动时的位置估计两组空间点，保存的是世界坐标与深度。
// 用户替换素材、调节景深、改变路径和移动幅度时，重新计算屏幕投影。
// 部分可见点在不同画幅下的素材顺序有变化，最后一列依次为方形、横屏、竖屏、四比五和四比三。
const locations = [
  [
    [0, -0.3993, -0.6622, 0.7564, [8, 0, 0, 0, 0]],
    [4, -0.6219, -0.7804, 0.5875, [7, 4, 4, 4, 4]],
    [4, 0.0748, -0.7546, 0.5038, [2, 4, 5, 3, 4]],
    [0, -0.9223, -1.2443, 0.7657, [4, 0, 6, 0, 0]],
    [4, -0.3831, -0.3978, 0.4449, [4, 4, 4, 4, 4]],
    [8, -0.7374, -0.5639, 0.3876, [8, 8, 8, 8, 8]],
    [3, -0.2011, -1.2288, 0.8819, [2, 3, 3, 3, 3]],
    [1, -0.5044, -1.2302, 0.8617, [8, 1, 2, 0, 1]],
    [2, -0.5353, -0.0046, 0.2915, [2, 2, 8, 2, 2]],
    [5, -0.6765, -0.6413, 0.042, [1, 5, 5, 5, 5]],
    [8, -0.7027, -0.4591, 0.197, [8, 8, 8, 8, 8]],
    [5, 0.2692, 0.0895, 0.0, [5, 5, 5, 5, 5]],
    [4, 0.4271, -0.53, 0.7781],
    [1, 0.3137, -1.346, 0.9439],
    [4, 0.5476, -0.2475, 0.3023],
    [3, 0.6544, -0.6109, 0.5968],
    [0, 0.3642, 0.4963, 0.7998],
    [0, 0.0183, 0.658, 0.5921],
    [7, 0.868, 0.5259, 0.7672],
    [7, 0.7004, 0.0728, 0.4836],
    [5, 0.7937, -0.26, 0.479],
    [2, -0.0336, 0.0156, 0.7083],
    [6, 0.0069, 0.3048, 0.6634],
    [8, 0.2074, 0.9045, 0.6727],
    [8, -0.1463, 0.6573, 0.2853],
    [0, -0.262, 0.2762, 0.276],
    [1, -0.382, 0.4879, 0.9175],
    [8, 0.4207, 1.0765, 0.5549],
    [6, 0.1597, 0.7919, 0.1768],
    [7, -1.0717, 0.1913, 0.8726],
    [1, -1.1342, 0.7125, 0.9625],
    [5, -0.8395, 0.6988, 0.4805],
    [1, -0.3731, 0.8187, 0.3023],
    [6, -0.8321, 0.3624, 0.6293],
  ],
  [
    [2, -0.0512, 0.0293, 0.7114, [1, 2, 6, 2, 2]],
    [5, 0.2273, -0.225, 0.4806, [4, 5, 7, 5, 5]],
    [2, 0.2983, 0.1478, 0.0026, [1, 2, 7, 2, 2]],
    [6, -0.3597, -0.504, 0.4314, [1, 6, 6, 5, 6]],
    [7, -0.4366, 0.4698, 0.2739, [2, 7, 7, 7, 7]],
    [6, 0.014, 0.5098, 0.66, [5, 6, 8, 6, 6]],
    [7, 0.5331, 0.3984, 0.3209, [7, 7, 7, 7, 7]],
    [1, 0.3247, -0.6095, 0.9707, [5, 1, 1, 0, 1]],
    [7, 1.0824, -1.0186, 0.5933],
    [8, 0.9055, -0.4171, 0.3034],
    [5, 1.3212, -0.4266, 0.4806],
    [2, 2.0871, -1.0472, 0.8405],
    [2, 1.8435, -0.1324, 0.683],
    [6, 0.695, -0.5246, 0.0967],
    [4, 2.9357, 1.2752, 0.8864],
    [7, 1.6096, 1.3618, 0.4424],
    [6, 2.4258, 1.5405, 0.8514],
    [2, 1.5566, 1.2594, 0.7005],
    [3, 2.0219, 0.7781, 0.4456],
    [5, 1.7156, 1.0898, 0.1339],
    [4, 0.0333, 1.0883, 0.5878],
    [8, -0.2434, 1.0941, 0.2859],
    [5, 0.3461, 1.5044, 0.671],
    [5, 0.2668, 1.3164, 0.1744],
    [4, -0.6342, -0.6682, 0.4434],
    [3, -1.0341, -0.2985, 0.7038],
    [6, -0.8889, -0.0139, 0.2914],
    [6, -0.6597, -0.1964, 0.8318],
    [0, -1.777, -1.0422, 0.7782],
  ],
];
export function parallax(s, { W, H, card, ratio, n }, x, y) {
  const near = s.presetId === "Parallax 02",
    span = 1 + s.Spread / 100;
  const format = [1, 16 / 9, 9 / 16, 4 / 5, 4 / 3].findIndex(
    (r) => abs(W / H - r) < 0.001,
  );
  const measured = s.Seed === 10 ? locations[near ? 0 : 1] : [];
  const rand = randomGenerator(s.Seed),
    planes = [];
  for (let j = 0; j < n; j++) {
    let [i, a, b, z, order] = measured[j] || [j, 0, 0, rand()];
    if (measured[j]) {
      i = order?.[format] ?? i;
      a /= near ? 2.8 : 4;
      b /= near ? 2.8 : 4;
    } else {
      // 补齐未观测的外围卡片，避免重复填充已测区域。
      for (let pass = 0; pass < 20; pass++) {
        a = rand() - 0.5;
        b = rand() - 0.5;
        const v = 1.7 * (0.4 + 0.6 * z);
        if (
          !measured.length ||
          Math.max(
            abs(a * (near ? 2.8 : 4) + (near ? v / 3 : 0)),
            abs(b * (near ? 2.8 : 4) + (near ? v / 2 : 0)),
          ) > 0.69
        )
          break;
      }
    }
    const speed = (1.7 * (1 - s.Depth * (1 - z)) * s.Travel) / 100;
    const w = (mix(s["Far size"], s["Near size"], z) * W) / 1080,
      h = w / ratio(i);
    const dx = (mod(a * span - x * speed + span / 2, span) - span / 2) * W;
    const dy = (mod(b * span - y * speed + span / 2, span) - span / 2) * H;
    if (abs(dx) < (W + w) / 2 && abs(dy) < (H + h) / 2)
      planes.push({ i, x: dx, y: dy, w, h, z });
  }
  for (const { i, x: dx, y: dy, w, h, z } of planes.sort(byDepth))
    card(i, dx, dy, w, h, { light: 1 - s["Distance fade"] * (1 - z) });
}
