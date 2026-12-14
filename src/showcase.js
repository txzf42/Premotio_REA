import { clamp, mod, step, ease } from "./model";
import { randomGenerator } from "./gravity";

const { PI, cos, sin, abs, floor } = Math,
  rad = PI / 180,
  tau = PI * 2;

// 每个条带在一个循环中平移整数个周期。把横向错位绑定到行号，拖动时间轴不重排。
const strips = {
  1: [
    [0, 0],
    [1, 5],
    [-2, 1],
    [3, 6],
  ],
  2: [
    [0, 0],
    [0.116, 5],
    [-4 / 3, 1],
    [0.35, 6],
    [-11 / 3, 3],
    [2.587, 8],
  ],
  3: [
    [0, 0],
    [0.116, 5],
    [-0.263, 1],
    [1, 6],
    [-1.03, 3],
    [2.59, 8],
    [-3, 4],
    [3.823, 8],
    [0.445, 4],
    [2, 1],
    [-2.32, 7],
    [5.3, 4],
  ],
};
export function frames(s, { W, H, ratio, card, view, u, sign, n }) {
  const rows = s["Rows per step"],
    pattern = strips[rows],
    beats = pattern.length / rows;
  const q = (step(u * beats, s) * sign) / beats;
  const size = (W * s["Card size"]) / 100,
    dy = size + s.Gap,
    dx = size * ratio(0) + s.Gap;
  const tilt = s.Tilt * rad,
    reach = Math.abs(W * cos(tilt)) + Math.abs(H * sin(tilt)),
    across = Math.abs(W * sin(tilt)) + Math.abs(H * cos(tilt));
  view(1000, [0, 0, tilt]);
  const y = q * pattern.length,
    cols = Math.max(1, s["Row sweep"]);
  for (
    let j = Math.floor(y - across / dy / 2) - 1;
    j <= Math.ceil(y + across / dy / 2) + 1;
    j++
  ) {
    const row = mod(j, pattern.length),
      [bias, start] = pattern[row];
    const shift = bias + (row % 2 ? -1 : 1) * s["Row sweep"] * q;
    const side = Math.min(32, Math.ceil(reach / dx / 2) + 1);
    for (
      let col = -Math.round(shift) - side;
      col <= -Math.round(shift) + side;
      col++
    ) {
      const i = mod((n === 9 ? start : row * cols) - mod(col, cols), n);
      card(i, (col + shift) * dx, (j - y) * dy, dx - s.Gap, size);
    }
  }
}

// 沿书脊逐页翻转，当前可见的正反两面使用同一弯曲网格。
export function magazine(s, { W, H, ratio, card, view, u }) {
  const count = s.Pages - 2,
    forward = u < 0.5,
    t = (u * 2) % 1;
  const delay = Math.max(0.02, 0.86 - 1.55 * s.Stagger);
  const progress = clamp(
    t / ((1 - s.Hold) * Math.min(1, 0.34 + 1.76 * s.Stagger)),
  );
  const time = (forward ? progress : 1 - progress) * (1 + delay * (count - 1));
  const focal = Math.max(400, (abs(s["Camera distance"]) * 60) / s.Perspective);
  view(focal);
  const width =
    (Math.min(H * ratio(0) * 0.417, W * 0.548) * s["Page size"]) / 100;
  const height = width / ratio(0);
  const turning = [];
  let left = 0,
    right = 2 * count + 1;
  for (let j = 0; j < count; j++) {
    const f = ease(clamp(time - j * delay), s);
    if (f >= 1) left = 2 * j + 2;
    else if (f <= 0) right = Math.min(right, 2 * j + 1);
    else turning.push([j, f]);
  }
  const page = (idx, f) => {
    const back = f > 0.5;
    const angle = PI * f;
    const lit = 0.01 * (s.Ambient + (100 - s.Ambient) * abs(cos(angle)));
    card(idx, 0, 0, width, height, {
      mx: back,
      light: clamp((lit * s.Light) / 100, 0, 1.5),
      curl: [3, angle, s["Turn bend"] / 100, s["Resting curl"] / 100],
    });
  };
  page(left, 1);
  page(right, 0);
  for (const [j, f] of turning.sort(
    (a, b) => abs(b[1] - 0.5) - abs(a[1] - 0.5),
  ))
    page(2 * j + (f > 0.5 ? 2 : 1), f);
}

export function flex(s, { n, ratio, card, u, view }) {
  const theta = s.Angle * rad,
    dx = cos(theta),
    dy = -sin(theta);
  const q = step(u * n, s),
    h = s["Card size"],
    w = h * ratio(0),
    pitch = abs(dx) * w + abs(dy) * h + s.Gap;
  const d = Math.max(120, (s.Distance * 100) / s.Perspective);
  view(d);
  // 弯折沿行进方向传播。中心平直时保持原始宽高。
  for (let j = floor(q) - 6; j <= floor(q) + 6; j++) {
    const index = mod(-j, n),
      delta = q - j,
      p = delta * pitch;
    const bend =
      sin(Math.min(1, abs(delta)) * PI) *
      s.Bend *
      rad *
      (s.Curl === "Towards" ? 1 : -1);
    card(index, p * dx, p * dy, h * ratio(index), h, {
      curl: [4, theta, bend, s.Shade],
    });
  }
}

export function wall(s, { n, ratio, card, u, view, sign, W, H }) {
  const vertical = s["Lanes run"] === "Vertical",
    cw = s["Card size"],
    ch = cw / ratio(0),
    length = (vertical ? ch : cw) + s.Gap,
    across = (vertical ? cw : ch) + s.Gap,
    extent = vertical ? H : W,
    q = step(u * n, s) * sign,
    lanes = s.Lanes,
    camera = s["Camera distance"],
    radius = (s.Curvature > 0 ? 69000 : 78000) / Math.max(1, abs(s.Curvature)),
    curved = s.Curvature !== 0;
  const rotation = [
    -s["Rotate X"] * rad,
    s["Rotate Y"] * rad,
    s["Rotate Z"] * rad,
  ];
  view(camera, rotation, 100000 / (camera * s.Perspective));
  const deck = [],
    random = randomGenerator(s.Seed);
  // 首个种子的各列采用对照测得的相对偏移、纵深和尺寸；更换种子重新排布。
  const scatter =
    s.Seed === 1 && s.arrangement && n === 9 && lanes === 3
      ? s.arrangement
      : Array.from({ length: n * lanes }, () => [
          random() - 0.5,
          random() - 0.5,
          random() - 0.5,
          random() - 0.5,
        ]);
  const stride = Math.ceil(n / lanes);
  for (let row = 0; row < lanes; row++) {
    const path = (row - (lanes - 1) * 0.5) * across;
    const opposed = s["Opposed lanes"] && row % 2;
    const shift =
      q * (opposed ? -1 : 1) + (s["Brick offset"] && row % 2 ? 0.5 : 0);
    const half = Math.min(
      56,
      Math.ceil((extent / length) * Math.max(1, s.Perspective / 100)) + 3,
    );
    for (
      let j = -Math.round(shift) - half;
      j <= -Math.round(shift) + half;
      j++
    ) {
      const i = mod((vertical ? row : lanes - 1 - row) * stride + j, n);
      const [sx, sy, sz, sw] = scatter[row * n + i];
      const along = (j + shift + sx * s.Scatter) * length,
        side = path + sy * s.Scatter * across;
      const theta = curved ? along / radius : 0;
      if (
        abs(theta) >
        (s.Curvature < 0 ? 1.55 : Math.acos(radius / (radius + camera)))
      )
        continue;
      const t = curved ? sin(theta) * radius : along;
      const edge = Math.abs(along) / Math.max(1, extent);
      const visibility = 1 - s["Edge fade"] * clamp((edge - 0.55) * 4);
      if (visibility <= 0) continue;
      const z =
        (cos(theta) - 1) * radius * Math.sign(s.Curvature) +
        sz * s["Depth layers"] * 350;
      const x = vertical ? side : t,
        y = vertical ? -t : side;
      const depth =
        x * sin(rotation[1]) +
        (y * sin(rotation[0]) + z * cos(rotation[0])) * cos(rotation[1]);
      const width = cw * (1 + sw * s["Size variation"] * 2);
      const angle = theta * Math.sign(s.Curvature);
      if (depth >= camera * 0.94) continue;
      deck.push({ i, x, y, z, width, angle, depth, visibility });
    }
  }
  for (const { i, x, y, z, width, angle, depth, visibility } of deck.sort(
    (a, b) => a.depth - b.depth,
  )) {
    card(i, x, y, width, width / ratio(i), {
      z,
      rx: vertical ? angle : 0,
      ry: vertical ? 0 : -angle,
      alpha:
        visibility *
        (1 - clamp((camera * 0.35 - depth) / camera) * s["Depth fade"]),
    });
  }
}

// 圆角跑道以弧长定位，直线和圆角切换处保持速度连续。
function lap(u, w, h, r) {
  r = Math.min(w / 2, h / 2, r);
  const a = w - 2 * r,
    b = h - 2 * r,
    arc = (r * PI) / 2;
  let d = mod(u) * (2 * a + 2 * b + 4 * arc) + a / 2;
  for (let j = 0; j < 4; j++) {
    const line = j % 2 ? b : a,
      theta = (j * PI) / 2;
    const x = [a / 2, w / 2, -a / 2, -w / 2][j],
      y = [-h / 2, b / 2, h / 2, -b / 2][j];
    if (d < line)
      return [x + (d - line) * cos(theta), y + (d - line) * sin(theta)];
    d -= line;
    if (d < arc)
      return [
        x + r * (sin(theta + d / r) - sin(theta)),
        y - r * (cos(theta + d / r) - cos(theta)),
      ];
    d -= arc;
  }
  return [-w / 2 + r + d, -h / 2];
}
export function track(s, context) {
  if (["Disk", "Torus"].includes(s.Track)) return orbitTrack(s, context);
  const { u, n, sign, ratio, card, view } = context;
  const w = s["Track width"],
    mobius = s.Track === "Mobius",
    pitch = s.Pitch * rad,
    yaw = s.Yaw * rad;
  const q = mobius ? ease(u, s) * n * sign : step(u * n, s) * sign;
  view(
    s["Camera distance"],
    [-pitch, mobius ? 0 : -yaw, 0],
    100000 / (s.Perspective * s["Camera distance"]),
  );
  const planes = [];
  for (let j = 0; j < n; j++) {
    const phase = (q + j) / n,
      a = phase * tau + yaw;
    const [x, y, z] = mobius
      ? [(sin(a) * w) / 2, 0, (cos(a) * w) / 2]
      : [...lap(phase, w, s["Track height"], s["Corner bend"]), 0];
    const depth = -y * sin(pitch) + z * cos(pitch);
    planes.push({ j, x, y, z, a, depth });
  }
  for (const { j, x, y, z, a, depth } of planes.sort(
    (a, b) => a.depth - b.depth,
  )) {
    // 半圈扭转的轨道在背向观察者时反转纹理纵轴，消除接缝处的翻面。
    const roll = mobius ? -(a - yaw) * 0.5 : 0;
    const facing =
      cos(roll) * (cos(a) * cos(pitch) - (w * 0.5) / s["Camera distance"]) +
      sin(roll) * sin(pitch);
    const width = s["Card size"];
    card(j, x, y, width, width / ratio(j), {
      z,
      ry: mobius ? -a : 0,
      rx: roll,
      my: mobius && facing < 0,
      alpha: 1 - s["Depth fade"] * clamp(0.5 - depth / w),
    });
  }
}

// 两层圆盘与环管上的卡片始终朝向相机，先变换中心，再按实际纵深绘制。
function orbitTrack(s, { u, n, sign, ratio, card, view }) {
  const disk = s.Track === "Disk",
    pitch = s.Pitch * rad,
    yaw = s.Yaw * rad,
    time = ease(u, s) * tau * sign,
    camera = s["Camera distance"],
    r = s["Track width"] / 2;
  view(camera, [0, 0, 0], 100000 / (camera * s.Perspective));
  const planes = [];
  const place = (i, x, y, z, rz = 0, scale = 1) => {
    const depth = z * cos(pitch) - y * sin(pitch);
    planes.push({ i, x, y: y * cos(pitch) + z * sin(pitch), depth, rz, scale });
  };
  if (disk) {
    const inner = Math.max(1, Math.floor((n - 1) * 0.45)),
      outer = Math.max(1, Math.round((n - 1) / 2));
    place(0, 0, -s["Hero float"] * sin(time * 2), 0, 0, s["Hero scale"]);
    for (const [start, count, radius] of [
      [1, inner, r],
      [inner + 1, outer, s["Outer ring width"] / 2],
    ]) {
      for (let j = 0; j < count; j++) {
        const phase =
            (j * tau) / count + time * (start === 1 || count % 2 ? 1 : 0.5),
          a = phase + yaw;
        place(
          start + (start === 1 ? j : j % Math.ceil(count / 2)),
          radius * sin(a),
          0,
          radius * cos(a),
          cos(phase) * s.Banking * rad,
        );
      }
    }
  } else {
    for (let i = 0; i < n; i++) {
      const a = (i * tau) / n + time + yaw,
        dive = a * s["Dives per lap"],
        tube = s["Tube radius"];
      const radius = r + tube * cos(dive);
      const scale = 1 - (1 - s["Centre squeeze"]) * sin(dive / 2) ** 2;
      place(
        i < 9 ? i : i - 7,
        radius * sin(a),
        -tube * sin(dive),
        radius * cos(a),
        0,
        scale,
      );
    }
  }
  for (const { i, x, y, depth, rz, scale } of planes.sort(
    (a, b) => a.depth - b.depth,
  )) {
    const width = s["Card size"] * scale;
    card(i, x, y, width, width / ratio(i), {
      z: depth,
      rz,
      light: 1 - s["Depth fade"] * clamp(0.5 - depth / (2 * r)),
    });
  }
}
