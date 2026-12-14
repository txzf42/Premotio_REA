import "@fontsource-variable/inter";
import { setMany } from "idb-keyval";
import { prepare, seekVideos, draw, urls } from "../src/renderer";
import { total } from "../src/model";
import { encode } from "../src/export";
import { downloadPackage } from "../src/archive";

let doc;
window.loadProject = async (project, files) => {
  const input = document.querySelector("input").files;
  const ids = new Map(),
    entries = [];
  for (const [i, meta] of files.entries()) {
    const key = meta.type + ":" + crypto.randomUUID() + ":" + meta.name;
    const file = new File([input[i]], meta.name, { type: input[i].type });
    if (!file.type.startsWith(meta.type + "/") || file.size !== meta.size)
      throw Error("素材格式或大小异常 " + meta.name);
    ids.set(meta.id, key);
    entries.push([key, file]);
    urls.set(key, URL.createObjectURL(file));
  }
  doc = project;
  for (const s of doc.shots) {
    s.media = s.media.map((k) => ids.get(k));
    if (s.bg) s.bg = ids.get(s.bg);
  }
  if (doc.logo) doc.logo.id = ids.get(doc.logo.id);
  if (doc.sound) doc.sound = ids.get(doc.sound);
  await setMany(entries);
  await prepare(doc);
};
window.sheet = async (requested) => {
  const duration = total(doc.shots);
  const times = requested ?? [];
  if (!requested) {
    let t = 0;
    for (const s of doc.shots) {
      if (t > 0 && s.join !== "Cut") times.push(t + s.seconds * 0.5);
      times.push(t + s.Duration * 0.45);
      t += s.Duration;
    }
    times.unshift(0);
    times.push(duration - 1 / doc.fps);
    if (times.length > 12)
      times.splice(
        0,
        times.length,
        ...Array.from(
          { length: 12 },
          (_, i) => times[Math.round((i * (times.length - 1)) / 11)],
        ),
      );
  }
  const tile = document.createElement("canvas"),
    out = document.createElement("canvas");
  const scale = 420 / Math.max(doc.w, doc.h);
  const w = (tile.width = Math.round(doc.w * scale)),
    h = (tile.height = Math.round(doc.h * scale));
  const cols = Math.min(
    times.length,
    Math.ceil(Math.sqrt(((times.length * h) / w) * 1.4)),
  );
  out.width = w * cols;
  out.height = (h + 28) * Math.ceil(times.length / cols);
  const c = out.getContext("2d");
  c.fillStyle = "#19191c";
  c.fillRect(0, 0, out.width, out.height);
  for (const [i, t] of times.entries()) {
    await seekVideos(doc, t);
    draw(tile, doc, t, false);
    const x = (i % cols) * w,
      y = Math.floor(i / cols) * (h + 28);
    c.drawImage(tile, x, y);
    c.fillStyle = "#e1e1e5";
    c.font = "14px monospace";
    c.fillText(t.toFixed(2) + " s", x + 9, y + h + 19);
  }
  return { times, data: out.toDataURL("image/jpeg", 0.92).split(",")[1] };
};
window.generate = async (type, size) => {
  if (type === "zip") await downloadPackage(doc, window.report);
  else await encode(doc, size, "MP4", window.report, { current: false });
};
