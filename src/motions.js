import { scenes, parallax } from "./scenes";
import { orbit, ripple, tour } from "./spatial";
import { flyby, collage, mosaic, fold } from "./layouts";
import { frames, magazine, flex, wall, track } from "./showcase";
import { clamp, ease, mod, step } from "./model";
import { gravityCards, randomGenerator } from "./gravity";
const { sin, cos, abs, floor, PI } = Math,
  rad = PI / 180,
  tau = 2 * PI;
const mix = (a, b, t) => a + (b - a) * t;

// 按独立图层计算变换。每个镜头仅依赖时间和参数，播放、任意定位和导出共享同一计算过程。
const layouts = {
  ...scenes,
  Tour: tour,
  Orbit: orbit,
  Ripple: ripple,
  Flyby: flyby,
  Collage: collage,
  Mosaic: mosaic,
  Frames: frames,
  Magazine: magazine,
  Flex: flex,
  Wall: wall,
  Track: track,
};
export function motion(s, context) {
  if (layouts[s.name]) return layouts[s.name](s, context);
  const { W, H, u, n, ratio, card, sign, view } = context;
  const C = s["Card size"],
    D = s.Direction,
    G = s.Gap,
    dir = ["Left", "Up"].includes(D) ? -1 : 1;
  const shifts = ["Rotate X", "Rotate Y", "Rotate Z"].map(
    (k) => (s[k] || 0) * rad,
  );
  const fit = (i, w, h) =>
    s["Media fit"] === "Fit"
      ? Math.min(w, h * ratio(i))
      : Math.max(w, h * ratio(i));
  switch (s.name) {
    case "Coverflow": {
      view(
        (s["Camera distance"] * 100) / s.Perspective,
        [-shifts[0], shifts[1], shifts[2]],
        1,
      );
      const v = s["Strip runs"] === "Vertical",
        q = step(u * n, s) * sign,
        limit = s["Neighbours per side"];
      const slots = Array.from(
        { length: 2 * limit + 2 },
        (_, j) => floor(q) + j - limit,
      ).sort((a, b) => abs(b - q) - abs(a - q));
      for (const j of slots) {
        const i = mod(j, n),
          x = j - q,
          d = abs(x),
          side = clamp(d),
          edge = Math.sign(x) * side;
        const t =
          edge * s["Centre to neighbour"] + (x - edge) * s["Neighbour spacing"];
        const w = C * mix(1, s["Side scale"], side);
        card(i, v ? 0 : t, v ? t : 0, w, w / ratio(i), {
          rx: (v ? s["Side turn"] * edge : s["Side lean"] * side) * rad,
          ry: (v ? -s["Side lean"] : s["Side turn"]) * edge * rad,
          z: -side * s["Side push"],
          light: 1 - side * s["Side dimming"],
          alpha: clamp(limit + 1 - d),
        });
      }
      break;
    }
    case "Carousel 3D": {
      const vert = s.Axis === "Vertical",
        turns = s["Steps per turn"],
        q = (step(u * turns, s) / turns) * sign;
      const [rx, ry, rz] = shifts;
      const bladesInWorld = s.presetId && Number(s.presetId.slice(-2)) >= 4;
      const mediaCount = s.media.length;
      const remainder = n % mediaCount;
      const camera = s["Camera distance"];
      // 镜头视角以画布高度为基准。铰链沿平面法线偏移，转轴位置保持不变。
      const lens = (10 * s["Lens length"]) / camera;
      view(
        camera,
        [
          -rx,
          ry,
          rz + (bladesInWorld ? -context.phase : u) * s["Rolls per shot"] * tau,
        ],
        bladesInWorld ? (lens * H) / 2268 : lens,
      );
      const blades = [];
      for (let i = 0; i < n; i++) {
        const a = (i / n + q) * tau,
          turn = a + s["Blade twist"] * rad;
        const r = bladesInWorld
          ? s.Radius * (vert ? 1 : -1)
          : s.Radius * ratio(i);
        const off = s["Hinge offset"];
        const origin = r * cos(a) + off * (bladesInWorld ? -sin(a) : cos(turn));
        const x = vert ? origin : 0,
          y = vert ? 0 : origin;
        const z = r * sin(a) + off * (bladesInWorld ? cos(a) : sin(turn));
        const depth = x * sin(ry) + (-y * sin(rx) + z * cos(rx)) * cos(ry);
        const normal = vert
          ? -sin(turn) * sin(ry) + cos(turn) * cos(ry) * cos(rx)
          : cos(turn - rx) * cos(ry);
        const back = bladesInWorld
          ? normal * camera + origin * sin(turn) - z * cos(turn) < 0
          : (vert ? normal : cos(turn + rx)) < 0;
        if (!s["Back faces"] && back) continue;
        blades.push({ i, x, y, z, turn, depth, back });
      }
      for (const { i, x, y, z, turn, depth, back } of blades.sort(
        (a, b) => a.depth - b.depth,
      )) {
        const w = bladesInWorld ? C : C * ratio(i);
        // 叶片按旋转方向取图。末组不足一轮时居中取图，避免回环接缝紧挨两张相同素材。
        const slot = bladesInWorld && sign > 0 ? mod(-i, n) : i;
        const index =
          bladesInWorld && n > mediaCount && slot >= n - remainder
            ? slot + floor((mediaCount - remainder) / 2)
            : slot;
        card(index, x, y, w, w / ratio(index), {
          depth: bladesInWorld,
          z,
          ry: vert ? turn : 0,
          rx: vert ? 0 : turn,
          mx:
            (vert || bladesInWorld) &&
            back !== (bladesInWorld && s["Blade twist"] === 180),
          my: bladesInWorld ? s["Blade twist"] === 180 : !vert && back,
          [bladesInWorld ? "light" : "alpha"]:
            1 - s["Depth fade"] * clamp(0.5 - depth / (2 * s.Radius)),
        });
      }
      break;
    }
    case "Stack": {
      const visible = Math.min(n, s.Visible),
        q = u * n,
        base = floor(q),
        zoom = s.Zoom / 100;
      const horizontal = ["Left", "Right"].includes(D),
        diagonal = D === "Diagonal";
      const extent = H * zoom,
        span =
          extent * 0.0625 * (1 - 1 / visible) +
          (visible === 3 ? s.Stagger * extent * 0.14 : 0);
      const depthLoss = Math.min(0.32, s.Perspective * 0.0032);
      const delay = Math.min(0.9, s.Stagger);
      // 从当前层向上一层连续推进，出口和入口各保留一张过渡卡。
      for (let j = visible; j >= 0; j--) {
        const i = s["Solo card"] ? 0 : mod(base + j, n);
        const f = ease(
          clamp((mod(q) / (1 - s.Hold) - (delay * j) / visible) / (1 - delay)),
          s,
        );
        const rank = j - f,
          t = (horizontal ? Math.max(0, rank) : rank) / (visible - 1);
        const depth = 1 - Math.pow(Math.max(0, 1 - t), 0.75);
        const height = ((extent * C) / 100) * (1 - depthLoss * depth);
        const dist =
          dir * (span - (span + extent * 0.0625) * (0.8 * t + 0.2 * depth));
        const alpha =
          clamp(1 + rank * (horizontal ? 2 : 2.4)) * clamp(visible - rank);
        // 横向卡片移出前景，后排保持实心，避免透出更远的图。
        const light = 1 - clamp(t) * s["Depth fade"];
        const dx = diagonal
            ? span * 0.8 * (1 - 2 * t)
            : horizontal
              ? dist * (1.09 - 0.17 * clamp(t)) +
                dir * Math.max(0, -rank) * W * 1.21
              : 0,
          dy = horizontal
            ? -H * 0.0125
            : diagonal
              ? span * 0.8 * (1 - 2 * t)
              : dist;
        card(
          i,
          dx,
          dy,
          height * ratio(i),
          height,
          horizontal ? { alpha, light } : { alpha: alpha * light },
        );
      }
      break;
    }
    case "Snap": {
      const q = step(u * n, s),
        f = mod(q),
        i = mod(Math.round(q), n),
        z = sin(PI * f),
        phase = f < 0.5 ? f : f - 1;
      const w = C * 10.8 * 0.833 * (1 + s["Swing scale"] * 0.01 * z);
      card(i, 0, 0, w, w / ratio(i), {
        rz: phase * sign * rad * s.Turn,
        blur: z * s["Motion blur"] * 0.24,
      });
      break;
    }
    case "Bloom": {
      const v = step(u * 2 - (s.Hold || 0) * 0.5, s),
        spread = 1 - abs(v - 1),
        w = C * 10.8 * ratio(0);
      for (let j = 0; j < n; j++) {
        const h = w / ratio(j),
          r = h * (s.Pivot / 100 - 0.5);
        const a =
          (s["Start angle"] + (s.Spread * spread * j) / (n - 1)) * rad +
          v * PI * s.Turns * sign;
        card(j, r * sin(a), -h * 0.3 - r * cos(a), w, h, {
          rz: a,
          alpha: j < n - 1 ? clamp(spread * 30) : 1,
        });
      }
      break;
    }
    case "Bento": {
      const w = (W * s["Box size"]) / 100,
        h = (H * s["Box size"]) / 100;
      const top = ["Hero-top", "Hero-bottom"].includes(s.Layout);
      const side = ["Hero-top", "Hero-left"].includes(s.Layout) ? 1 : -1;
      const boxes = top
        ? [
            [0, -0.25, 1, 0.5],
            [-0.25, 0.25, 0.5, 0.5],
            [0.25, 0.125, 0.5, 0.25],
            [0.25, 0.375, 0.5, 0.25],
          ]
        : [
            [-0.21, 0, 0.58, 1],
            [0.29, -0.33, 0.42, 0.34],
            [0.29, 0.005, 0.42, 0.33],
            [0.29, 0.335, 0.42, 0.33],
          ];
      for (const [j, [cx, cy, bw, bh]] of boxes.entries()) {
        const cw = Math.max(1, w * bw - G),
          ch = Math.max(1, h * bh - G);
        const x = cx * w * (top ? 1 : side),
          y = cy * h * (top ? side : 1);
        const t = u * s.Waves,
          wave = floor(t),
          lag = (s.Stagger * j) / 3;
        const direction = (j + wave) % 4;
        const phase = ease(
          clamp((mod(t) / (1 - s.Hold) - lag) / Math.max(0.01, 1 - s.Stagger)),
          s,
        );
        for (let k = 0; k < 2; k++) {
          if ((k && !phase) || (!k && phase === 1)) continue;
          const i = mod(wave + k, s.Waves) * 4 + j;
          const width =
            s["Media fit"] === "Fit" ? Math.min(cw, ch * ratio(i)) : cw;
          card(
            i,
            x,
            y,
            width,
            s["Media fit"] === "Fit" ? width / ratio(i) : ch,
            {
              zoom:
                1 +
                (s["Media fit"] === "Fit" ? 0 : 0.03) +
                (k ? 1 - phase : phase) * s["Settle zoom"] * 0.01,
              pan: [
                (phase - k) * [1, 0, -1, 0][direction],
                (phase - k) * [0, 1, 0, -1][direction],
              ],
            },
          );
        }
      }
      break;
    }
    case "Wheel": {
      const count = s["Repeat images"] ? n * 2 : n,
        q = step(u * n, s);
      if (s["Backdrop image"])
        card(mod(Math.round(-q * sign), n), 0, 0, W, H, { light: 0.55 });
      for (let i = 0; i < count; i++) {
        const a =
            (tau * ((Number(s.presetId?.slice(-2)) >= 3 ? -i : i) + q * sign)) /
            count,
          r = s["Wheel radius"],
          focus = clamp(1 - abs(mod(a / tau + 0.5) - 0.5) * n);
        const w = s["Thumb size"] * (1 + focus * (s["Top thumb scale"] - 1));
        card(i % n, r * sin(a), -r * cos(a), w, w / ratio(i % n), {
          rz: s["Thumbs follow the wheel"] ? a : 0,
          alpha: 1 - (s["Fade at the bottom"] * (1 - cos(a))) / 2,
        });
      }
      break;
    }
    case "Flip": {
      if (s.presetId && s.presetId !== "Flip 01") return fold(s, context);
      const vert = ["Up", "Down"].includes(D),
        q = step(u * n, s),
        f = mod(q),
        a = PI * f;
      const length = C + G,
        half = (s.Visible - 1) / 2;
      for (let j = -Math.ceil(half) - 1; j <= Math.ceil(half) + 1; j++) {
        const rank = j + f,
          off = rank * length * dir,
          edge = clamp(half + 1 - abs(rank));
        const i = mod(floor(q) - j + 1, n),
          w = vert ? C * ratio(i) : C;
        if (edge === 0) continue;
        const fold = sin(a) * Math.sign(rank) * dir;
        card(i, vert ? 0 : off, vert ? off : 0, w, w / ratio(i), {
          rx: vert ? fold * 0.55 : 0,
          ry: vert ? 0 : fold * 0.55,
          light: 1 - abs(fold) * s["Fold shade"],
          alpha: edge,
        });
      }
      break;
    }
    case "Spin": {
      const q = step(u * n, s),
        index = Math.round(q),
        i = mod(index, n),
        angle = (q - index) * PI * sign;
      const w = s["Image size"] * 10.8;
      view(100000 / s.Perspective);
      card(i, 0, 0, w, w / ratio(i), {
        rx: s.Axis === "X" ? angle : 0,
        ry: s.Axis === "Y" ? -angle : 0,
      });
      break;
    }
    case "Parallax": {
      const route = s.route.length ? s.route : [24],
        q = step(u * route.length, s),
        f = mod(q),
        start = route[floor(q) % route.length],
        end = route[(floor(q) + 1) % route.length];
      const x = (mix(start % 7, end % 7, f) - 3) / 6,
        y = (mix(floor(start / 7), floor(end / 7), f) - 3) / 6;
      if (s.presetId === "Parallax 02" || s.presetId === "Parallax 03")
        return parallax(s, context, x, y);
      const rand = randomGenerator(s.Seed),
        sw = s.Spread / 100;
      for (let j = 0; j < n; j++) {
        const z = j / (n - 1),
          w = mix(s["Far size"], s["Near size"], z) * ratio(j),
          h = w / ratio(j),
          speed = ((0.3 + z * s.Depth) * s.Travel) / 100;
        const pos = (t, ext, span) =>
          (mod(rand() - (t * speed) / sw) - 0.5) * (ext * sw + span);
        const dx = pos(x, W, w),
          dy = pos(y, H, h);
        if (abs(dx) < (W + w) / 2 && abs(dy) < (H + h) / 2)
          card(j, dx, dy, w, h, { alpha: 1 - s["Distance fade"] * (1 - z) });
      }
      break;
    }
    case "Scale": {
      const recede = s.Style === "Recede",
        q = u * n,
        layers = s["Layers alive"];
      for (let j = Math.ceil(layers); j >= 0; j--) {
        const i = mod(floor(q) + (recede ? j + 1 + Math.floor(layers) : -j), n),
          age = clamp((j + (recede ? 1 - mod(q) : mod(q))) / layers),
          z = ease(age, s);
        const w = ((fit(i, W, H) * s["Full size"]) / 100) * z,
          h = w / ratio(i);
        const anchor = s["Grow from"];
        card(
          i,
          ((anchor === "Left" ? -1 : anchor === "Right" ? 1 : 0) * (W - w)) / 2,
          ((anchor === "Top" ? -1 : anchor === "Bottom" ? 1 : 0) * (H - h)) / 2,
          w,
          h,
          { rz: (1 - z) * s["Spin in"] * rad },
        );
      }
      break;
    }
    case "Wipe": {
      const q = u * n,
        f = ease(mod(q) / (1 - s.Hold), s),
        i = mod(floor(q), n),
        v = ["Up", "Down"].includes(D);
      const angle = s.Shape === "Angle" ? -s["Edge angle"] * rad : 0;
      const dx = (v ? -sin(angle) : cos(angle)) * dir,
        dy = (v ? cos(angle) : sin(angle)) * dir;
      const size = s["Frame size"] / 100;
      for (let j = 0; j <= 1; j++) {
        if (j && !f) continue;
        const k = mod(i + j, n),
          w = (s["Media fit"] === "Fit" ? fit(k, W, H) : W) * size,
          h = s["Media fit"] === "Fit" ? w / ratio(k) : H * size;
        const shape = s.Shape,
          mode = { Box: 1, Center: 2, Split: 3, Blinds: 4, Tiles: 5 }[shape];
        const sizeFactor = j && shape === "Pop" ? f : 1;
        const shift = j && shape === "Rise" ? f - 1 : 0;
        card(
          k,
          shift * dx * w,
          shift * dy * h,
          w * sizeFactor,
          h * sizeFactor,
          {
            alpha: j && shape === "Fade" ? f : 1,
            zoom:
              1 +
              ((shape === "Fade"
                ? j
                  ? 1.5 - f * 0.5
                  : 1 - f * 0.5
                : j
                  ? 1
                  : 1 - f) *
                s["Settle zoom"]) /
                100,
            crop:
              shape === "Fade"
                ? [
                    (k % 2 ? 1 : -1) *
                      (j ? 1.5 - f * 0.5 : 1 - f * 0.5) *
                      s["Settle zoom"] *
                      0.0036,
                    0,
                  ]
                : null,
            reveal: j && mode && f < 1 ? [mode, f, s.Parts, s.Spread] : null,
            mask:
              j && f < 1 && (mode || shape === "Angle" || shape === "Edge")
                ? [dx, dy, f, shape === "Angle" ? s["Edge glow"] : 0]
                : null,
            feather: s.Shape === "Edge" ? s.Feather / 100 : 0,
          },
        );
      }
      break;
    }
    case "Flicker": {
      const q = (s.Pacing === "Equal" ? u : ease(u, s)) * s.Cuts,
        i = floor(q),
        f =
          s.presetId === "Flicker 01"
            ? mod(q)
            : mod(ease(mod(q + 0.5), s) + 0.5),
        d = s["Drift direction"];
      const scale =
        s.Change === "Scale"
          ? 1 +
            ((f - 0.5) *
              (s["Scale direction"] === "Reverse" ? -1 : 1) *
              (s["Scale amount"] ?? s["Drift amount"])) /
              100
          : 1;
      const size = (s.Size / 100) * scale,
        drift = s.Change === "Drift" ? (f - 0.5) * s["Drift amount"] * 0.01 : 0;
      const dx = (d === "Right" ? 1 : d === "Left" ? -1 : 0) * drift,
        dy = (d === "Down" ? 1 : d === "Up" ? -1 : 0) * drift;
      card(i, dx * W, dy * H, W * size, H * size);
      break;
    }
    case "Gravity":
      gravityCards(s, u, W, H, ratio, card);
      break;
  }
}
