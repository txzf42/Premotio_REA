import {
  BlobReader,
  BlobWriter,
  ZipReader,
  ZipWriter,
  TextReader,
  TextWriter,
} from "@zip.js/zip.js/lib/zip-core-external.js";
import { getMany, setMany } from "idb-keyval";
import {
  label,
  names,
  range,
  samples,
  screens,
  preset,
  options as choices,
} from "./model";
import { urls } from "./renderer";

const version = 1;
const manifest = "project.json";
const format = "motion-studio";
const options = { useWebWorkers: false, level: 0, checkSignature: true };
const maxManifest = 16 * 1024 * 1024;
const valid = (ok) => {
  if (!ok) throw Error("Invalid project package");
};
const clean = (s) =>
  s
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_")
    .trim()
    .slice(-140) || "untitled";

// 只遍历会被工作台读取的文件引用，保留镜头顺序、重复引用和自存预设的重置目标。
function mapAssets(project, resolve) {
  for (const shot of project.shots) {
    shot.media = shot.media.map((key) => resolve(key, ["image", "video"]));
    for (const layer of [shot, shot.initial]) {
      if (layer?.bg != null) layer.bg = resolve(layer.bg, ["image"]);
    }
  }
  if (project.logo) project.logo.id = resolve(project.logo.id, ["image"]);
  if (project.sound) project.sound = resolve(project.sound, ["audio"]);
}

function checkProject(p) {
  valid(
    typeof p?.title === "string" && Array.isArray(p.shots) && p.shots.length,
  );
  valid([24, 25, 30, 60].includes(p.fps) && typeof p.ratio === "string");
  valid(
    [p.w, p.h].every((n) => Number.isFinite(n) && n >= 1 && n <= 8192) &&
      Math.max(p.w / p.h, p.h / p.w) <= 32,
  );
  valid(
    Array.isArray(p.texts) &&
      p.texts.every(
        (l) =>
          l &&
          !l.id &&
          typeof l.text === "string" &&
          typeof l.font === "string",
      ),
  );
  valid(!p.logo || typeof p.logo.id === "string");
  for (const layer of [...p.texts, p.logo].filter(Boolean)) {
    valid([layer.x, layer.y, layer.size].every(Number.isFinite));
    if (!layer.id)
      valid([layer.start, layer.end, layer.weight].every(Number.isFinite));
  }
  valid(
    !p.sound || (typeof p.sound === "string" && p.volume >= 0 && p.volume <= 1),
  );
  for (const s of p.shots) {
    valid(typeof s?.name === "string" && Array.isArray(s.media));
    const id = label(s);
    valid(s.seconds == null || Number.isFinite(s.seconds));
    valid(s.from >= 0 && s.tail >= 0 && s.from + s.tail < s.Duration);
    if (s.name === "Grid") valid(Array.isArray(s.route));
    if (s.name === "Marquee")
      valid(Array.isArray(s.Offsets) && Array.isArray(s["Lane speed"]));
    valid(names.includes(id) && id.slice(0, -3) === s.name);
    valid(
      Number.isFinite(s.Duration) &&
        s.Duration > 0 &&
        Number.isFinite(s.from) &&
        Number.isFinite(s.tail),
    );
    valid(
      !s.initial ||
        (!s.initial.media &&
          !s.initial.initial &&
          typeof s.initial === "object"),
    );
    for (const layer of [s, s.initial].filter(Boolean)) {
      // 拒绝非法几何参数，避免损坏的文件成为下次启动时自动打开的项目。
      const base = preset(id);
      for (const [key, [, min, max]] of Object.entries(range(s.name))) {
        const value = layer[key];
        if (value != null && value !== base[key])
          valid(Number.isFinite(value) && value >= min && value <= max);
      }
      valid(!layer.name || layer.name === s.name);
      valid(!layer.presetId || layer.presetId === id);
      if (layer["Card aspect"] != null)
        valid(choices["Card aspect"].includes(layer["Card aspect"]));
      if (layer.curve != null) valid(layer.curve.length === 4);
      for (const key of [
        "Color",
        "End",
        "Wire colour",
        "Accent colour",
        "Ease",
        "join",
        "title",
      ]) {
        if (layer[key] != null) valid(typeof layer[key] === "string");
      }
      for (const key of ["curve", "route", "Offsets", "Lane speed"]) {
        if (layer[key] != null)
          valid(Array.isArray(layer[key]) && layer[key].every(Number.isFinite));
      }
    }
  }
}

export async function downloadPackage(doc, progress) {
  const project = structuredClone(doc);
  checkProject(project);
  const paths = new Map();
  for (const shot of project.shots) {
    shot.fittedDemo ??= shot.media.some((key) => screens.includes(key));
  }
  mapAssets(project, (key) => {
    if (!paths.has(key)) {
      const name = key.split("/").pop().split(":").pop();
      paths.set(
        key,
        "media/" + String(paths.size + 1).padStart(3, "0") + "-" + clean(name),
      );
    }
    return paths.get(key);
  });
  const ids = [...paths.keys()];
  const files = await getMany(ids);
  const writer = new ZipWriter(new BlobWriter("application/zip"), options);
  const assets = [];
  for (const [i, id] of ids.entries()) {
    let file = files[i];
    if (samples.includes(id) || screens.includes(id)) {
      const res = await fetch(id);
      if (res.ok) file = await res.blob();
    }
    if (!(file instanceof Blob) || !/^(image|video|audio)\//.test(file.type))
      throw Error("Missing media. Check this project before exporting.");
    const path = paths.get(id);
    assets.push({
      path,
      type: file.type,
      name: file.name || id.split("/").pop(),
      size: file.size,
    });
    await writer.add(path, new BlobReader(file), {
      onprogress: (n, total) =>
        progress((i + n / (total || 1)) / (ids.length + 1)),
    });
  }
  const data = JSON.stringify({ format, version, project, assets });
  if (new Blob([data]).size > maxManifest)
    throw Error("Project data is too large");
  await writer.add(manifest, new TextReader(data));
  const url = URL.createObjectURL(await writer.close());
  const a = document.createElement("a");
  a.href = url;
  a.download = clean(project.title) + ".motion.zip";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// 本格式只存储原始文件。限制清单大小、校验每个文件，绝不按包内路径访问网络或本地文件。
export async function readPackage(file, progress) {
  const reader = new ZipReader(new BlobReader(file), options);
  try {
    const entries = new Map();
    let size = 0;
    for await (const entry of reader.getEntriesGenerator()) {
      size += entry.uncompressedSize;
      valid(
        !entry.directory &&
          !entry.encrypted &&
          entry.compressionMethod === 0 &&
          entry.uncompressedSize === entry.compressedSize &&
          size <= file.size &&
          !entries.has(entry.filename),
      );
      entries.set(entry.filename, entry);
    }
    const meta = entries.get(manifest);
    valid(meta && meta.uncompressedSize <= maxManifest);
    const data = JSON.parse(
      await meta.getData(new TextWriter(), { checkSignature: true }),
    );
    valid(data?.format === format);
    if (data.version !== version) throw Error("Unsupported project version");
    const { project, assets } = data;
    checkProject(project);
    valid(Array.isArray(assets) && entries.size === assets.length + 1);
    const records = new Map();
    for (const a of assets) {
      valid(
        /^media\/[0-9]+-[^/\\]+$/.test(a?.path) &&
          !records.has(a.path) &&
          typeof a.name === "string" &&
          typeof a.type === "string" &&
          /^(image|video|audio)\/[\w.+-]+$/i.test(a.type) &&
          entries.get(a.path)?.uncompressedSize === a.size,
      );
      const kind = a.type.split("/")[0];
      const id = kind + ":" + crypto.randomUUID() + ":" + clean(a.name);
      records.set(a.path, { id, kind });
    }
    const used = new Set();
    mapAssets(project, (path, kinds) => {
      const record = records.get(path);
      valid(record && kinds.includes(record.kind));
      used.add(path);
      return record.id;
    });
    valid(used.size === assets.length);
    const files = [];
    for (const [i, a] of assets.entries()) {
      const blob = await entries.get(a.path).getData(new BlobWriter(a.type), {
        checkSignature: true,
        onprogress: (n, total) =>
          progress((i + n / (total || 1)) / (assets.length + 1)),
      });
      valid(blob.size === a.size);
      files.push([
        records.get(a.path).id,
        new File([blob], clean(a.name), { type: a.type }),
      ]);
    }
    return { project, files };
  } finally {
    await reader.close();
  }
}

export async function storePackage({ project, files }, title) {
  const doc = {
    ...project,
    id: crypto.randomUUID(),
    title,
    autoTitle: false,
    modified: Date.now(),
  };
  // 全部文件和项目同时提交，失败时保留当前工作台及其存档。
  await setMany([...files, ["project:" + doc.id, doc]]);
  for (const [key, file] of files) urls.set(key, URL.createObjectURL(file));
  return doc;
}
