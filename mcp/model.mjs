import { z } from "zod";
import {
  catalog,
  names,
  options,
  range,
  sections,
  ratios,
  transitions,
  preset,
  screens,
  blank,
  total,
  categories,
} from "../src/model.js";
import en from "../src/preset-en.json" with { type: "json" };
import zh from "../src/zh.json" with { type: "json" };
import families from "../src/families.json" with { type: "json" };

export const presetId = z
  .string()
  .refine((id) => names.includes(id), "请使用 find_motion 返回的完整编号");
const file = z.string().min(1).max(500).describe("list_assets 返回的素材编号");
const fraction = z.number().min(0).max(1);
const color = z.string().regex(/^#[\da-f]{6}$/i);
const layer = {
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
  size: z.number().min(1).max(1080),
  opacity: fraction.default(1),
};
const caption = z
  .object({
    ...layer,
    text: z.string().min(1).max(500),
    start: z.number().nonnegative(),
    end: z.number().positive(),
    weight: z.number().int().min(100).max(900).default(600),
    font: z
      .enum(["Inter Variable", "Arial", "PingFang SC", "Georgia", "Songti SC"])
      .default("Inter Variable"),
    color: color.default("#ffffff"),
    animation: z.enum(["None", "Rise", "Fade", "Scale"]).default("Rise"),
  })
  .strict();
const params = z.record(
  z.string().max(80),
  z.union([
    z.number().finite(),
    z.string().max(80),
    z.boolean(),
    z.array(z.number().finite()).max(49),
  ]),
);
export const shot = z
  .object({
    preset: presetId,
    media: z.array(file).min(1).max(60),
    seconds: z
      .number()
      .positive()
      .max(120)
      .describe("镜头秒数，范围查 describe_preset"),
    transition: z.enum(transitions).optional(),
    transitionSeconds: z.number().min(0.05).max(3).optional(),
    background: file.optional(),
    params: params
      .optional()
      .describe("仅用 describe_preset 列出的参数名与取值"),
  })
  .strict();
export const settings = {
  title: z.string().trim().min(1).max(90),
  ratio: z.enum(ratios),
  fps: z.union([24, 25, 30, 60].map((x) => z.literal(x))),
  texts: z.array(caption).max(30).optional(),
  logo: z
    .object({ ...layer, id: file })
    .strict()
    .nullable()
    .optional(),
  sound: z
    .object({
      id: file,
      offset: z.number().nonnegative().default(0),
      volume: fraction.default(1),
    })
    .strict()
    .nullable()
    .optional(),
};
export const draft = z
  .object({ ...settings, shots: z.array(shot).min(1).max(40) })
  .strict();
const easings = [
  "none",
  "expo.out",
  "expo.inOut",
  "sine.inOut",
  "back.out",
  "Bezier",
  ...[1, 2, 3, 4].flatMap((n) =>
    ["in", "out", "inOut"].map((t) => "power" + n + "." + t),
  ),
];
const direction = ["Up", "Down", "Left", "Right"];
const choices = (n, k) =>
  ({
    Facing: ["Spiral", "Globe"].includes(n)
      ? ["Camera", "Radial"]
      : options.Facing,
    "Card rotation":
      n === "Rings" ? ["Upright", "Radial"] : options["Card rotation"],
    Mode:
      n === "Juggle"
        ? ["Toss", "Places"]
        : n === "Mosaic"
          ? ["Assemble", "Pop", "Spotlight"]
          : options.Mode,
    Axis: n === "Spin" ? ["X", "Y"] : options.Axis,
    Direction:
      n === "Stack"
        ? [...direction, "Diagonal"]
        : ["Carousel", "Deck", "Flip", "Wipe"].includes(n)
          ? direction
          : options.Direction,
    Ease: easings,
    Background: ["Solid", "Gradient"],
  })[k] ?? options[k];
export function summary(id) {
  const s = preset(id, screens),
    family = s.name;
  return {
    id,
    family: families[family],
    name: catalog[id][0],
    use: catalog[id][1],
    english: en[id],
    category: Object.keys(categories).find((k) =>
      categories[k].includes(family),
    ),
    seconds: s.Duration,
    count: s.Count,
  };
}
export function describe(id) {
  const s = preset(id, screens),
    n = s.name,
    r = range(n);
  const keys = [
    ...sections[n]
      .filter(Boolean)
      .flatMap((x) => x.split("|"))
      .map((k) => (k === "Camera route" ? "route" : k)),
    ...["Cycles", "Hold", "Stagger", "Offset", "Grain", "Opacity"].filter(
      (k) => r[k],
    ),
    "Ease",
    "curve",
    "Card aspect",
    "Background",
    "Color",
    "End",
    "Gradient angle",
    "Distortion",
    "Polarity",
    "Amount",
    "Reach",
    "Smear",
    "Split",
    "With motion",
    ...(n === "Wall" ? ["Lane"] : []),
  ];
  const p = Object.create(null);
  for (const k of keys) {
    const entry = { label: zh[k] ?? k, default: s[k] ?? false };
    if (r[k]) {
      const [, min, max] = r[k];
      const integer =
        /^(Count|Cycles|Lanes|Rows|Columns|Seed|Parts|Steps|Sheets in the air|Wire grid|Copies|Layers|Turns|Passes|Cards|Slabs per row|Rings|Per ring|Cards per ring|Cards per lane|Images|Tiles|Slabs across|Rolls per shot|Neighbours per side|Visible|Waves|Cuts|Steps per turn|Cells per loop|Rows per step|Pages|Dives per lap|Rows \(0 = auto\)|Rounds|Stops \(0 = every card\)|Turns per loop|Steps per pass|Stops|Laps per loop|Rays by the hole|Rays at the edges)$/.test(
          k,
        );
      Object.assign(entry, { type: integer ? "integer" : "number", min, max });
    } else if (choices(n, k))
      Object.assign(entry, { type: "enum", choices: choices(n, k) });
    else if (["route", "curve", "Offsets", "Lane speed"].includes(k)) {
      const [min, max, length] = {
        route: [0, 48],
        curve: [0, 1, 4],
        Offsets: [-100, 100, 6],
        "Lane speed": [0, 10, 6],
      }[k];
      Object.assign(entry, { type: "array", length, min, max });
    } else entry.type = /colour|^Color$|^End$/.test(k) ? "color" : "boolean";
    p[k] = entry;
  }
  return {
    ...summary(id),
    secondsRange: r.Duration.slice(1),
    parameters: p,
    notes:
      "部分参数随模式生效。curve 搭配 Bezier，渐变需 Gradient，背景图用 background。网格路径从 0 到 48。请用预览检查画幅与遮挡。",
  };
}
export function compile(spec) {
  const d = blank(),
    [w, h] = spec.ratio.split(":").map(Number);
  const shots = spec.shots.map((step, i) => {
    const s = preset(step.preset, screens);
    const {
      secondsRange: [min, max],
      parameters,
    } = describe(step.preset);
    const fail = (msg) => {
      throw Error("镜头 " + (i + 1) + " " + step.preset + " " + msg);
    };
    if (step.seconds < min || step.seconds > max)
      fail("时长应在 " + min + "–" + max + " 秒");
    for (const [k, v] of Object.entries(step.params ?? {})) {
      const f = parameters[k];
      if (!f) fail("不支持 " + k + "，请先查 describe_preset");
      const inRange = (x) => typeof x === "number" && x >= f.min && x <= f.max;
      const ok =
        f.type === "boolean"
          ? typeof v === "boolean"
          : f.type === "color"
            ? color.safeParse(v).success
            : f.type === "enum"
              ? f.choices.includes(v)
              : f.type === "array"
                ? Array.isArray(v) &&
                  v.length > 0 &&
                  (!f.length || v.length === f.length) &&
                  v.every(
                    (x) => inRange(x) && (k !== "route" || Number.isInteger(x)),
                  )
                : inRange(v) && (f.type !== "integer" || Number.isInteger(v));
      if (!ok) fail(k + " 取值不合法 " + JSON.stringify(f));
      s[k] = v;
    }
    if (step.transitionSeconds > step.seconds) fail("转场不能长于镜头");
    if (i === 0 && step.transition && step.transition !== "Cut")
      fail("首镜头没有前一个画面，请省略转场");
    if (step.background) {
      s.bg = step.background;
      s.Background = "Media";
    }
    return {
      ...s,
      media: step.media,
      Duration: step.seconds,
      join: step.transition ?? "Cut",
      seconds: step.transitionSeconds ?? Math.min(0.32, step.seconds),
    };
  });
  const seconds = total(shots);
  if (seconds > 120.000001) throw Error("个人版单次最长 120 秒，请分段导出");
  for (const t of spec.texts ?? [])
    if (t.start >= t.end || t.end > seconds + 1e-6)
      throw Error("字幕起止时间须在项目时长内");
  return {
    ...d,
    w,
    h,
    shots,
    ratio: spec.ratio,
    title: spec.title,
    autoTitle: false,
    fps: spec.fps,
    texts: spec.texts ?? [],
    logo: spec.logo ?? undefined,
    sound: spec.sound?.id,
    volume: spec.sound?.volume ?? 1,
    offset: spec.sound?.offset ?? 0,
  };
}
