import { join, resolve, extname, basename } from "node:path";
import { homedir } from "node:os";
import {
  mkdir,
  readFile,
  readdir,
  stat,
  realpath,
  writeFile,
  link,
  unlink,
  open,
} from "node:fs/promises";
import { constants } from "node:fs";
import { randomUUID, createHash } from "node:crypto";
import { draft, compile } from "./model.mjs";
import { total } from "../src/model.js";

export const root = resolve(import.meta.dirname, "..");
export const home = resolve(
  process.env.MOTION_HOME || join(homedir(), "Movies", "动效助手"),
);
export const input = join(home, "素材"),
  output = join(home, "输出"),
  state = join(home, ".工作区"),
  projects = join(state, "projects"),
  cache = join(state, "assets"),
  jobs = join(state, "jobs");
export async function init() {
  for (const dir of [home, input, output, state, projects, cache, jobs]) {
    await mkdir(dir, { recursive: true, mode: 0o700 });
    if (
      dir !== home &&
      (await realpath(dir)) !==
        join(await realpath(home), dir.slice(home.length + 1))
    )
      throw Error("工作目录不允许使用符号链接 " + dir);
  }
}
const types = {
  image: ["png", "jpg", "jpeg", "webp", "svg", "avif"],
  video: ["mp4", "webm", "mov", "m4v"],
  audio: ["mp3", "wav", "m4a", "aac", "ogg", "flac"],
};
const maxBytes = 256 * 1024 * 1024;
export async function assets() {
  const list = new Map();
  async function scan(dir, prefix = "", depth = 0) {
    for (const e of await readdir(dir, { withFileTypes: true })) {
      if (e.name.startsWith(".") || e.isSymbolicLink()) continue;
      const id = prefix + e.name,
        path = join(dir, e.name);
      if (e.isDirectory() && depth < 6) await scan(path, id + "/", depth + 1);
      if (!e.isFile()) continue;
      const ext = extname(id).slice(1).toLowerCase();
      const type = Object.keys(types).find((t) => types[t].includes(ext));
      if (!type) continue;
      const { size } = await stat(path);
      list.set(id, { id, type, size, path });
    }
  }
  await scan(input);
  await scan(join(root, "public", "showcase"), "@demo/");
  return list;
}
// 版本保留素材快照。后续同名文件被替换时，仍可复现已经确认的镜头。
async function snapshot(asset) {
  const { path, id, type } = asset;
  const parent = id.startsWith("@demo/")
    ? join(root, "public", "showcase")
    : input;
  if (
    (await realpath(path)) !==
    join(await realpath(parent), id.replace(/^@demo\//, ""))
  )
    throw Error("素材路径已变更，请重新列出素材");
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const info = await file.stat();
    if (!info.isFile() || !info.size || info.size > maxBytes)
      throw Error("素材为空或超过 256 MB " + id);
    const data = await file.readFile();
    const key =
      createHash("sha256").update(data).digest("hex") +
      extname(path).toLowerCase();
    await publish(join(cache, key), data, true);
    return { key, id, type, size: data.length, name: basename(id) };
  } finally {
    await file.close();
  }
}
async function publish(path, data, reuse = false) {
  const tmp = join(state, randomUUID() + ".tmp");
  await writeFile(tmp, data, { flag: "wx", mode: 0o600 });
  try {
    await link(tmp, path);
  } catch (e) {
    if (e.code !== "EEXIST") throw e;
    if (!reuse) throw Error("版本已有更新，请 get_project 后重新修改");
  } finally {
    await unlink(tmp);
  }
}
export function overview({ id, version, spec, created }) {
  const { title, ratio, fps, shots } = spec;
  const seconds = +total(compile(spec).shots).toFixed(6);
  return {
    id,
    version,
    title,
    ratio,
    fps,
    seconds,
    frames: Math.ceil(seconds * fps - 1e-6),
    shotCount: shots.length,
    created,
  };
}
export async function getProject(id, v) {
  try {
    const dir = join(projects, id);
    const version =
      v ??
      Math.max(
        ...(await readdir(dir))
          .filter((n) => /^\d+\.json$/.test(n))
          .map((n) => parseInt(n)),
      );
    return JSON.parse(await readFile(join(dir, version + ".json"), "utf8"));
  } catch (e) {
    if (e.code === "ENOENT")
      throw Error("未找到此项目或版本，请先 list_projects");
    throw e;
  }
}
export async function listProjects() {
  const list = [];
  for (const id of await readdir(projects)) {
    if (!/^[a-f\d-]{36}$/.test(id)) continue;
    if (!(await readdir(join(projects, id))).length) continue;
    list.push(overview(await getProject(id)));
  }
  return list.sort((a, b) => b.created.localeCompare(a.created));
}
export async function saveProject(raw, base, source = base) {
  const spec = draft.parse(raw);
  const doc = compile(spec);
  const id = base?.id ?? randomUUID(),
    version = (base?.version ?? 0) + 1;
  const files = new Map(),
    old = new Map(source?.files.map((x) => [x.id, x]));
  const available = await assets();
  let bytes = 0;
  async function include(key, allowed) {
    if (!key) return;
    const a = old.get(key) ?? available.get(key);
    if (!a || !allowed.includes(a.type))
      throw Error("找不到相应类型的素材 " + key + "，请先 list_assets");
    if (files.has(key)) return;
    bytes += a.size;
    if (bytes > maxBytes || files.size >= 80)
      throw Error("单项目素材最多 80 个，合计不超过 256 MB");
    files.set(key, old.get(key) ?? (await snapshot(a)));
  }
  for (const s of doc.shots) {
    for (const key of s.media) await include(key, ["image", "video"]);
    await include(s.bg, ["image"]);
  }
  await include(doc.logo?.id, ["image"]);
  await include(doc.sound, ["audio"]);
  const project = {
    id,
    version,
    spec,
    files: [...files.values()],
    created: new Date().toISOString(),
  };
  await mkdir(join(projects, id), { recursive: true });
  await publish(join(projects, id, version + ".json"), JSON.stringify(project));
  return overview(project);
}
