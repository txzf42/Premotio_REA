import variants from "./variants.json" with { type: "json" };
import catalog from "./catalog.json" with { type: "json" };
export { catalog };
import ranges from "./ranges.json" with { type: "json" };
export const samples = Array.from({ length: 9 }, (_, i) =>
  import.meta.env?.MODE === "trial"
    ? "/showcase/" + (i + 1) + ".svg"
    : "/samples/" + (i + 1) + ".jpg",
);
export const screens = samples.map((_, i) => "/showcase/" + (i + 1) + ".svg");
export const categories = {
  Carousels: ["Coverflow", "Carousel", "Carousel 3D", "Wall", "Track", "Flyby"],
  Grids: ["Grid", "Bento", "Frames", "Collage", "Mosaic"],
  Decks: ["Stack", "Deck", "Snap", "Bloom", "Magazine", "Paper", "Juggle"],
  Rows: ["Marquee", "Roll", "Filmstrip", "Film", "Trail", "Tunnel", "Flex"],
  Reveals: ["Wipe", "Scale", "Flicker"],
  Rings: [
    "Ring",
    "Wheel",
    "Tour",
    "Orbit",
    "Globe",
    "Spiral",
    "Twist",
    "Rings",
  ],
  Flips: ["Spin", "Flip", "Ripple"],
  Fields: ["Parallax", "Field", "Proximity", "Hole"],
  Physics: ["Gravity"],
};
// 旧项目只记录系列名。新项目独立保存原站编号，变更参数不影响预设身份。
export const names = Object.keys(catalog);
// 排期用从一开始的闭区间，筛选和演示共享边界。
export const batches = [
  ["second", 51, 100],
  ["third", 101, 180],
  ["fourth", 181, 250],
  ["fifth", 251, 313],
]
  .filter(([, , last]) => last <= names.length)
  .map(([key, first, last]) => ({
    key,
    title: first + "–" + last,
    ids: names.slice(first - 1, last),
  }));
const original = { Grid: "08", Bloom: "02", Wheel: "02" };
export function label(value) {
  if (typeof value === "object") return value.presetId || label(value.name);
  return catalog[value] ? value : value + " " + (original[value] || "01");
}
export const dimension = (n) =>
  [
    "Grid",
    "Mosaic",
    "Frames",
    "Marquee",
    "Filmstrip",
    "Carousel",
    "Stack",
    "Snap",
    "Bloom",
    "Wheel",
    "Parallax",
    "Gravity",
    "Proximity",
    "Juggle",
    "Wipe",
    "Flicker",
    "Scale",
    "Bento",
  ].includes(n)
    ? "2D"
    : "3D";
export const ratios = ["3:4", "4:5", "9:16", "1:1", "4:3", "16:9"];
export const transitions = [
  "Cut",
  "Crossfade",
  "Dip",
  "Slide",
  "Push",
  "Wipe",
  "Zoom",
  "Blur",
  "Iris",
  "Whip",
];
const shifts = "Shift X|Shift Y",
  rotations = "Rotate X|Rotate Y|Rotate Z|" + shifts;
export const sections = {
  Paper: [
    "Sheet size|Corner radius|Sheets in the air|Spread|Seed",
    "Wind|Gusts|Turbulence|Curl|Flutter|Passes",
    "Flight depth|Distance|Perspective|" + shifts,
    "Shade",
  ],
  Field: [
    "Count|Spread|Card size|Corner radius|Tunnel start|Tunnel end",
    "Direction|Steps per pass",
    "Camera position|Perspective|" + shifts,
    "Distance fade",
  ],
  Proximity: [
    "Media fit|Count|Far size|Focus size|Focus reach|Size mix|Random tilt|Corner radius",
    "Build in / out",
    "Focus route|Pan range",
    "Atmosphere",
  ],
  Globe: [
    "Spin axis|Facing|Count|Radius|Back size|Front size|Corner radius|Back faces|Mirror media",
    "Motion|Direction|Steps per turn|Stops",
    "Camera distance|Perspective|" + rotations,
    "Depth fade",
  ],
  Spiral: [
    "Facing|Count|Coils|Radius|Height|Card size|Corner radius|Wobble|Mirror media",
    "Direction|Steps per turn",
    "View|Camera distance|Perspective|" + shifts,
    "Depth fade",
  ],
  Twist: [
    "Card size|Gap|Corner radius|Twist|Lean",
    "Direction|Turns|Rise",
    "Distance|Perspective|Rotate X|Rotate Z|" + shifts,
    "Shade",
  ],
  Rings: [
    "Rings|Cards|Inner radius|Ring gap|Depth gap|Card size|Corner radius|Card rotation|Ring tip",
    "Direction|Counter-spin|Laps per loop",
    "Pitch|Yaw|Camera distance|Perspective|" + shifts,
    "Depth fade",
  ],
  Hole: [
    "Count|Card size|Corner radius|Ring|Seed",
    "Way|Flight|Curl|Flutter",
    null,
    "Lens|Rays by the hole|Rays at the edges|Shade",
  ],
  Juggle: [
    "Count|Card size|Corner radius|Places|Throw height|Spread|Size variation|Seed",
    "Mode|Time in the air|All at once|Spin",
  ],
  Tour: [
    "Count|Card size|Corner radius|Room width|Room depth|Seed",
    "Direction|Stops (0 = every card)",
    "Camera path|Pull back|Circle radius|Camera height|Perspective|" + shifts,
    "Depth fade",
  ],
  Ripple: [
    "Flip axis|Count|Columns|Card size|Gap X|Gap Y|Corner radius|Lift",
    "Wave|Turns per loop",
    shifts,
    "Edge-on fade",
  ],
  Orbit: [
    "Facing|Count|Radius|Card size|Corner radius|Solo card",
    "Motion|Direction",
    "Tilt|Roll|Perspective|" + rotations,
    "Depth fade",
  ],
  Collage: [
    "Gap|Corner radius|Seed",
    "Depth in flight",
    "Camera route|Fill|Pull back|Perspective",
  ],
  Mosaic: [
    "Columns|Rows (0 = auto)|Gap|Corner radius|Seed",
    "Mode|Rounds|Scatter|Order|Visible share|Dimming",
  ],
  Flyby: [
    "Count|Card size|Corner radius",
    "Direction|Travel|Path angle|Sink|Yaw|Bank",
    "Camera distance|Perspective|" + shifts,
    "Fade out",
  ],
  Frames: [
    "Card size|Gap|Corner radius",
    "Direction|Rows per step|Row sweep",
    "Tilt|Shift X|Shift Y",
  ],
  Magazine: [
    "Pages|Page size|Corner radius",
    "Turn bend",
    "Camera distance|Perspective|Shift X|Shift Y",
    "Resting curl|Light|Ambient",
  ],
  Flex: [
    "Card size|Gap|Corner radius",
    "Angle|Bend|Curl",
    "Distance|Perspective|Shift X|Shift Y",
    "Shade",
  ],
  Wall: [
    "Lanes run|Brick offset|Lanes|Card size|Gap|Corner radius|Curvature|Scatter|Size variation|Depth layers|Seed",
    "Direction|Opposed lanes",
    "Camera distance|Perspective|" + rotations,
    "Edge fade|Depth fade",
  ],
  Track: [
    "Track|Count|Card size|Corner radius|Track width|Track height|Corner bend|Outer ring width|Hero scale|Tube radius|Centre squeeze",
    "Direction|Banking|Hero float|Dives per lap",
    "Pitch|Yaw|Camera distance|Perspective|Shift X|Shift Y",
    "Depth fade",
  ],
  Coverflow: [
    "Strip runs|Count|Neighbours per side|Card size|Corner radius|Centre to neighbour|Neighbour spacing|Side turn|Side lean|Side push|Side scale",
    "Direction",
    "Camera distance|Perspective|" + rotations,
    "Side dimming",
  ],
  "Carousel 3D": [
    "Axis|Count|Radius|Hinge offset|Blade twist|Card size|Corner radius|Back faces",
    "Direction|Steps per turn|Rolls per shot",
    "Camera distance|Lens length|" + rotations,
    "Depth fade",
  ],
  Stack: [
    "Count|Visible|Card size|Corner radius|Solo card",
    "Direction",
    "Zoom|Perspective|" + shifts,
    "Depth fade",
  ],
  Snap: [
    "Count|Card size|Corner radius",
    "Direction|Turn|Swing scale",
    shifts,
    "Motion blur",
  ],
  Bloom: [
    "Count|Card size|Spread|Pivot|Start angle|Corner radius",
    "Direction|Turns",
    shifts,
  ],
  Bento: [
    "Layout|Box size|Gap|Corner radius|Media fit",
    "Waves|Settle zoom",
    shifts,
  ],
  Wheel: [
    "Count|Repeat images|Wheel radius|Thumb size|Corner radius|Top thumb scale",
    "Direction|Thumbs follow the wheel",
    shifts,
    "Fade at the bottom|Backdrop image",
  ],
  Flip: [
    "Count|Visible|Card size|Gap|Corner radius",
    "Direction",
    null,
    "Fold shade",
  ],
  Spin: [
    "Axis|Count|Image size|Corner radius",
    "Direction",
    "Perspective|" + shifts,
  ],
  Parallax: [
    "Count|Far size|Near size|Corner radius|Spread|Depth|Seed",
    "Travel",
    "Camera route",
    "Distance fade",
  ],
  Scale: [
    "Grow from|Media fit|Count|Layers alive|Full size|Corner radius",
    "Style|Spin in",
    shifts,
  ],
  Wipe: [
    "Media fit|Count|Frame size|Corner radius|Shape",
    "Direction|Settle zoom",
    null,
    "Edge angle|Edge glow|Feather|Parts|Spread",
  ],
  Flicker: [
    "Cuts|Size|Corner radius",
    "Change|Pacing|Drift amount|Drift direction|Scale direction|Scale amount",
    shifts,
  ],
  Gravity: [
    "Count|Card size|Corner radius|Start tilt|Seed",
    "Gravity|Bounce|Friction|Spin|Drop every|Rest",
  ],

  Grid: [
    "Media fit|Card size|Gap|Corner radius",
    "Breathing gaps|Steady drift",
    "Camera route|Pull back",
  ],
  Marquee: [
    "Axis|Lanes|Count|Plane size|Corner radius|Gap|Card tilt|Cards upright|Seed",
    "Motion|Direction|Alternate|Offsets|Lane speed",
    "Angle|Shift X|Shift Y|Lane bow|Bow breathing",
  ],
  Trail: [
    "Path|Path width|Path height|Path tilt|Count|Card size|Corner radius|Card rotation|Focus|Far scale|Near scale|Focus reach",
    "Mode|Direction|Time on screen|Pop from|Fall away",
    "Shift X|Shift Y",
    "Birth blur|Effect|Effect amount|Seed",
  ],
  Tunnel: [
    "Cells per loop|Depth|Width|Height|Cell depth|Slab size|Corner radius|Twist per cell|Seed",
    "Direction",
    "Perspective|Shift X|Shift Y",
    "Slabs|Wireframe|Wire grid|Wire colour|Accent colour|Depth fade",
  ],
  Roll: [
    "Lane runs|Card size|Gap|Corner radius|Flat|Drum radius|Curl|Bend with speed",
    "Direction",
    "Distance|Perspective|Shift X|Shift Y",
    "Shade",
  ],
  Film: [
    "Frame height|Gap|Corner radius",
    "Motion|Direction|Drum radius",
    "Elevation|Distance|Perspective|Shift X|Shift Y",
    "Reflection|Floor gap|Shade",
  ],
  Filmstrip: [
    "Image fit|Count|Row height|Thumbnail size|Focus size|Gap|Corner radius",
    "Transition|Direction",
    "Shift X",
  ],
  Ring: [
    "Axis|Surface|Count|Radius|Card size|Corner radius|Back faces|Mirror media|Solo card",
    "Motion|Direction",
    "Camera distance|Perspective|Rotate X|Rotate Y|Rotate Z|Shift X|Shift Y",
    "Depth fade",
  ],
  Carousel: [
    "Count|Card size|Gap|Corner radius|Scale focus|Focus scale|Tilt|Tilt angle|Travel angle|Solo card",
    "Direction|Weave",
    "Shift X|Shift Y",
    "Edge fade",
  ],
  Deck: [
    "Two-sided|Solo card|Count|Card size|Corner radius|Spacing|Focus scale|Focus tilt",
    "Direction|Flip",
    "Camera distance|Perspective|Shift X|Shift Y",
    "Edge fade",
  ],
};
export const options = {
  "Spin axis": ["Y", "X", "Z"],
  "Focus route": [
    "Rhombus",
    "Circle",
    "Sweep",
    "Eight",
    "Bow",
    "Sway",
    "Wander",
  ],
  View: ["Side", "Top"],
  Focus: ["Move", "Centre"],
  Way: ["Out", "In"],
  Places: ["Triangle", "Diagonal", "Row"],
  "Camera path": ["Walk", "Circle"],
  "Flip axis": ["X", "Y"],
  Wave: ["Diagonal", "Col", "Row", "Index"],
  Facing: ["Camera", "Outward"],
  "Scale direction": ["Forward", "Reverse"],
  Order: ["Row", "Random"],
  "Strip runs": ["Horizontal", "Vertical"],
  Layout: ["Hero-left", "Hero-right", "Hero-top", "Hero-bottom"],
  Track: ["Mobius", "Racetrack", "Disk", "Torus"],
  "Lanes run": ["Horizontal", "Vertical"],
  Lane: ["Horizontal", "Vertical"],
  "Grow from": ["Center", "Left", "Right", "Top", "Bottom"],
  Style: ["Bloom", "Recede"],
  Shape: [
    "Angle",
    "Edge",
    "Blinds",
    "Box",
    "Fade",
    "Tiles",
    "Rise",
    "Split",
    "Pop",
    "Center",
  ],
  Change: ["Off", "Scale", "Drift"],
  Pacing: ["Equal", "Eased"],
  "Drift direction": ["Up", "Down", "Left", "Right"],

  "Media fit": ["Fit", "Fill"],
  "Image fit": ["Fill", "Fit"],
  "Steady drift": ["Off", "Up-left", "Left", "Right", "Up", "Down"],
  Axis: ["Horizontal", "Vertical"],
  Motion: ["Continuous", "Stepped"],
  Direction: ["Forward", "Reverse"],
  Path: ["Circle", "Figure eight", "Wave", "Heart", "Wander", "Eight", "Bow"],
  "Card rotation": ["Upright", "Tangent"],
  Mode: ["Trail", "Ring"],
  Effect: [
    "None",
    "Grayscale",
    "Invert",
    "Sepia",
    "RGB wave",
    "Blocks",
    "Shrink & dim",
    "Ghost",
    "Paper sheen",
    "Dust",
  ],
  "Lane runs": ["Vertical", "Horizontal"],
  Curl: ["Away", "Towards"],
  Transition: ["Wipe", "Slide"],
  Surface: ["Flat", "Cylinder"],
  "Scale focus": ["Off", "Center", "Start", "End"],
  Tilt: ["Off", "Fan", "Uniform", "Alternate"],
  Flip: ["Vertical", "Horizontal"],
  "Card aspect": ["Natural", ...ratios],
  Distortion: ["Off", "Flare", "Prism", "Bend"],
  Polarity: ["Out", "In"],
  Background: ["Solid", "Gradient", "Media"],
};
export const extra = {
  "Edge fade": [0, 0, 1],
  "Depth fade": [0, 0, 1],
  Slabs: [1, 0, 1],
  Wireframe: [0, 0, 1],
  "Wire grid": [4, 1, 20],
  "Birth blur": [0, 0, 80],
  Shade: [0.45, 0, 1],
  Reflection: [35, 0, 100],
  "Floor gap": [20, 0, 300],
  Amount: [140, 0, 400],
  Reach: [45, 5, 100],
  Smear: [18, 0, 120],
  Split: [12, 0, 120],
  Zoom: [100, 10, 400],
  "Gradient angle": [135, 0, 360],
  Volume: [1, 0, 1],
};
export const range = (n) => ({ ...extra, ...ranges[n] });
export const defaults = {
  Grid: {
    Distortion: "Bend",
    Ease: "power3.inOut",
    route: [22, 10, 26, 39, 24, 37],
  },
  Marquee: {
    Motion: "Stepped",
    Direction: "Reverse",
    Alternate: true,
    Offsets: [50, 0, 50, 0, 50, 0],
    "Lane speed": [1, 1, 1, 1, 1, 1],
    Ease: "power4.inOut",
  },
  Film: { Shade: 0.55 },
  Filmstrip: { Ease: "power3.inOut" },
  Tunnel: { "Depth fade": 0.45 },
  Ring: {
    Axis: "Vertical",
    "Back faces": true,
    "Mirror media": true,
    Motion: "Stepped",
    Ease: "power4.inOut",
  },
  Carousel: { Direction: "Left" },
  Deck: {
    Direction: "Down",
    "Two-sided": true,
    Ease: "Bezier",
    curve: [0.33, 0, 0, 1],
  },
};
export function preset(id, media = samples) {
  const presetId = label(id),
    n = presetId.slice(0, -3);

  const vals = Object.fromEntries(
    Object.entries({ ...options, ...range(n) }).map(([k, a]) => [k, a[0]]),
  );
  return {
    ...vals,
    name: n,
    presetId,
    fittedDemo: media === screens,
    media,
    from: 0,
    tail: 0,
    Ease: "none",
    curve: [0.46, 0, 0, 1],
    "With motion": true,
    "Wire colour": "#ffffff",
    "Accent colour": "#a278ff",
    Color: "#000000",
    End: "#6441f9",
    join: "Cut",
    seconds: 0.6,
    ...defaults[n],
    ...variants[presetId],
    // 界面演示优先保留完整标题和导航，普通海报沿用原预设构图。
    ...(media === screens && ["Bento", "Wipe"].includes(n)
      ? { "Media fit": "Fit", "Settle zoom": 0 }
      : {}),
    ...(media === screens && n === "Filmstrip" ? { "Image fit": "Fit" } : {}),
  };
}
// 预设的初值只跟编号和应用时的构图有关。替换素材不能改变重置目标。
export function initialPreset(s) {
  const demo = s.fittedDemo ?? s.media.some((id) => screens.includes(id));
  const base = preset(label(s), demo ? screens : samples);
  return s.initial
    ? { ...base, ...s.initial, initial: s.initial, title: s.title }
    : base;
}
export const sameValue = (a, b) =>
  a === b ||
  (typeof a === "number" && typeof b === "number" && Math.abs(a - b) < 1e-7) ||
  (Array.isArray(a) &&
    Array.isArray(b) &&
    a.length === b.length &&
    a.every((v, i) => sameValue(v, b[i]))) ||
  (a == null && b === false) ||
  (b == null && a === false);
export const blank = () => ({
  id: crypto.randomUUID(),
  title: "Untitled loop",
  autoTitle: true,
  ratio: "3:4",
  w: 3,
  h: 4,
  fps: 60,
  shots: [preset("Grid")],
  texts: [],
  volume: 1,
});
export const duration = (s) => Math.max(0.05, s.Duration - s.from - s.tail);
export const total = (shots) => shots.reduce((a, s) => a + duration(s), 0);
export function locate(shots, time) {
  let i = 0;
  while (i < shots.length - 1 && time >= duration(shots[i]) - 1e-7)
    time -= duration(shots[i++]);
  return [i, Math.max(0, time)];
}
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(x, b));
export const mod = (x, n = 1) => ((x % n) + n) % n;
export function ease(t, s) {
  t = clamp(t);
  let e = s.Ease;
  if (t === 0 || t === 1) return t;
  if (e === "expo.out") return 1 - 2 ** (-10 * t);
  if (e === "expo.inOut")
    return t < 0.5 ? 2 ** (20 * t - 10) / 2 : 1 - 2 ** (10 - 20 * t) / 2;
  if (e === "Bezier") {
    const [a, b, c, d] = s.curve,
      curve = (x, y, z) => 3 * x * (1 - x) * ((1 - x) * y + x * z) + x ** 3;
    let lo = 0,
      hi = 1;
    for (let i = 0; i < 15; i++) {
      let m = (lo + hi) / 2;
      if (curve(m, a, c) > t) hi = m;
      else lo = m;
    }
    return curve((lo + hi) / 2, b, d);
  }
  if (e === "none") return t;
  if (e === "back.out")
    return 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2;
  if (e === "sine.inOut") return 0.5 - 0.5 * Math.cos(Math.PI * t);
  const p = +e[5] + 1;
  return e.endsWith(".in")
    ? t ** p
    : e.endsWith(".out")
      ? 1 - (1 - t) ** p
      : t < 0.5
        ? (2 * t) ** p / 2
        : 1 - (2 - 2 * t) ** p / 2;
}
export const step = (x, s) =>
  Math.floor(x) + ease(mod(x) / (1 - (s.Hold || 0)), s);
