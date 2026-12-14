import React, {
  createContext,
  useContext,
  useLayoutEffect,
  useState,
} from "react";
import zh from "./zh.json";
import presetNames from "./preset-en.json";
import { catalog } from "./model";

// 内部参数名和预设编号保持稳定，翻译仅用于显示和搜索。
const families = {
  Paper: "纸张",
  Field: "空间分布",
  Proximity: "邻近感应",
  Globe: "球面",
  Spiral: "螺旋",
  Twist: "扭转",
  Rings: "多重圆环",
  Hole: "洞口",
  Juggle: "抛接",
  Tour: "环游",
  Ripple: "波纹",
  Orbit: "环绕",
  Collage: "拼贴",
  Mosaic: "马赛克",
  Flyby: "飞掠",
  Coverflow: "透视画廊",
  Carousel: "轮播",
  "Carousel 3D": "立体轮播",
  Wall: "展示墙",
  Track: "轨道",
  Grid: "网格",
  Bento: "分屏",
  Frames: "画框",
  Stack: "层叠",
  Deck: "卡组",
  Snap: "快翻",
  Bloom: "绽放",
  Magazine: "杂志",
  Marquee: "跑马灯",
  Roll: "卷轴",
  Filmstrip: "胶片条",
  Film: "胶片",
  Trail: "拖尾",
  Tunnel: "隧道",
  Flex: "弹性弯折",
  Wipe: "擦入",
  Scale: "缩放",
  Flicker: "快切",
  Ring: "圆环",
  Wheel: "转盘",
  Spin: "旋转",
  Flip: "翻页",
  Parallax: "视差",
  Gravity: "重力",
};
for (let p = 1; p <= 4; p++) {
  for (const [key, mode] of Object.entries({
    in: "缓入",
    out: "缓出",
    inOut: "缓入缓出",
  })) {
    zh["power" + p + "." + key] = ["二", "三", "四", "五"][p - 1] + "次" + mode;
  }
}
const Locale = createContext(null);
const langs = { zh: "简体中文", en: "English" };
const storageKey = "studio.language";
function initialLanguage() {
  const stored = localStorage.getItem(storageKey);
  if (Object.hasOwn(langs, stored)) return stored;
  return navigator.language.startsWith("zh") ? "zh" : "en";
}
export function LocaleProvider({ children }) {
  const [lang, set] = useState(initialLanguage);
  const cn = lang === "zh";
  const t = (key) =>
    cn && typeof key === "string" && Object.hasOwn(zh, key) ? zh[key] : key;
  const family = (name) => (cn ? (families[name] ?? name) : name);
  const presetLabel = (id) =>
    cn ? family(id.slice(0, -3)) + id.slice(-3) : id;
  const subtitle = (id) => (cn ? catalog[id]?.[0] : presetNames[id]);
  const projectName = (p) => (p.autoTitle ? t(p.title) : p.title);
  useLayoutEffect(() => {
    document.documentElement.lang = cn ? "zh-CN" : "en";
    document.title =
      import.meta.env.MODE === "trial"
        ? cn
          ? "动效工作台"
          : "Motion Studio"
        : "premotio · " + (cn ? "本地动效工作台" : "Local studio");
  }, [cn]);
  function change(next) {
    localStorage.setItem(storageKey, next);
    set(next);
  }
  return (
    <Locale.Provider
      value={{
        lang,
        cn,
        t,
        change,
        family,
        presetLabel,
        subtitle,
        projectName,
      }}
    >
      {children}
    </Locale.Provider>
  );
}
export const useLocale = () => useContext(Locale);
export function LanguageSwitch() {
  const { lang, change, cn } = useLocale();
  return (
    <div
      className="seg languages"
      role="group"
      aria-label={cn ? "语言" : "Language"}
    >
      {Object.entries(langs).map(([id, title]) => (
        <button
          key={id}
          lang={id}
          title={title}
          aria-label={title}
          aria-pressed={id === lang}
          onClick={() => change(id)}
        >
          {id === "zh" ? "中" : "EN"}
        </button>
      ))}
    </div>
  );
}
export function keywords(id) {
  return [
    id,
    families[id.slice(0, -3)] + id.slice(-3),
    families[id.slice(0, -3)] + id.slice(-2),
    presetNames[id],
    ...(catalog[id] || []),
  ]
    .join(" ")
    .toLowerCase();
}
