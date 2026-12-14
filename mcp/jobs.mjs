import { build } from "vite";
import { chromium } from "playwright";
import { randomUUID } from "node:crypto";
import { join, extname } from "node:path";
import { readFile, writeFile, mkdir, rename, rm } from "node:fs/promises";
import { root, cache, output, jobs, overview } from "./store.mjs";
import { compile } from "./model.mjs";

// 在内存中构建和拦截加载。渲染进程不启动网站，也不连接日常浏览器。
async function bundle() {
  const { output: items } = await build({
    root,
    configFile: false,
    envFile: false,
    publicDir: false,
    mode: "trial",
    logLevel: "silent",
    build: {
      write: false,
      rolldownOptions: { input: join(root, "mcp/browser.js") },
    },
  });
  const table = new Map();
  const mime = {
    ".js": "text/javascript",
    ".css": "text/css",
    ".woff2": "font/woff2",
  };
  let html = '<meta charset="utf-8"><input type="file" multiple>';
  for (const item of items) {
    const path = "/" + item.fileName,
      ext = extname(path);
    if (item.isEntry)
      html += '<script type="module" src="' + path + '"></script>';
    if (ext === ".css") html += '<link rel="stylesheet" href="' + path + '">';
    table.set(path, {
      contentType: mime[ext],
      body: item.type === "chunk" ? item.code : Buffer.from(item.source),
    });
  }
  table.set("/", { contentType: "text/html", body: html });
  table.set("/fonts.json", { contentType: "application/json", body: "{}" });
  for (let i = 1; i <= 9; i++) {
    const path = "/showcase/" + i + ".svg";
    table.set(path, {
      contentType: "image/svg+xml",
      body: await readFile(join(root, "public", path)),
    });
  }
  return table;
}
let resources;
const work = new Map();
let queue = Promise.resolve();
const statusPath = (id) => join(jobs, id + ".json");
async function persist(status) {
  const dest = statusPath(status.job);
  await writeFile(
    dest + ".tmp",
    JSON.stringify({ ...status, pid: process.pid }),
  );
  await rename(dest + ".tmp", dest);
}
export async function getJob(job) {
  if (work.has(job)) return { ...work.get(job).status };
  try {
    const { pid, ...status } = JSON.parse(
      await readFile(statusPath(job), "utf8"),
    );
    if (["queued", "running"].includes(status.state)) {
      try {
        process.kill(pid, 0);
      } catch {
        status.state = "interrupted";
        status.error = "连接进程已退出，请重新提交该版本";
      }
    }
    return status;
  } catch (e) {
    if (e.code === "ENOENT") throw Error("没有找到该任务编号");
    throw e;
  }
}
export async function cancelJob(job) {
  const w = work.get(job);
  if (!w) {
    const status = await getJob(job);
    if (["queued", "running"].includes(status.state))
      throw Error("请在启动渲染的助手连接中取消");
    return status;
  }
  if (["queued", "running"].includes(w.status.state)) {
    w.status.state = "cancelled";
    await w.browser?.close().catch(() => {});
  }
  return { ...w.status };
}
async function execute(w, project, opts) {
  const { status: s } = w;
  const dir = join(
    output,
    project.spec.title.replace(/[^\p{L}\p{N}_-]+/gu, "_").slice(0, 48) +
      "-v" +
      project.version +
      "-" +
      s.job.slice(0, 8),
  );
  let timer,
    created = false;
  try {
    if (s.state === "cancelled") return;
    s.state = "running";
    await persist(s);
    resources ??= await bundle();
    if (s.state === "cancelled") return;
    const browser = (w.browser = await chromium.launch({ channel: "chrome" }));
    if (s.state === "cancelled") return;
    timer = setTimeout(() => {
      s.error = "渲染超过 20 分钟，请分段导出";
      browser.close().catch(() => {});
    }, 1200000);
    const page = await browser.newPage({
      acceptDownloads: true,
      serviceWorkers: "block",
    });
    const local = "http://127.0.0.1";
    await page.route("**/*", (route) => {
      const u = new URL(route.request().url());
      const item = u.origin === local && resources.get(u.pathname);
      return item ? route.fulfill(item) : route.abort();
    });
    let start = 0,
      span = 1;
    await page.exposeFunction("report", (fraction) => {
      s.percent = Math.min(99, Math.round(100 * (start + span * fraction)));
    });
    await page.goto(local);
    await page
      .locator("input")
      .setInputFiles(project.files.map((f) => join(cache, f.key)));
    const doc = compile(project.spec);
    await page.evaluate(
      ([d, files]) => window.loadProject(d, files),
      [doc, project.files],
    );
    await mkdir(dir);
    created = true;
    const files = {};
    if (s.kind === "preview") {
      const { data, times } = await page.evaluate(
        (times) => window.sheet(times),
        opts.times,
      );
      s.times = times;
      files.sheet = join(dir, "关键帧.jpg");
      await writeFile(files.sheet, Buffer.from(data, "base64"));
    }
    if (s.kind === "render" || opts.clip) {
      span = opts.archive ? 0.9 : 1;
      files.video = join(dir, s.kind === "preview" ? "预览.mp4" : "成片.mp4");
      await save(page, "video", opts.size, files.video);
      const scale = opts.size / Math.min(doc.w, doc.h);
      s.resolution = [doc.w, doc.h].map((n) => 2 * Math.round((n * scale) / 2));
      start = span;
      span = 1 - start;
    }
    if (s.kind === "export" || opts.archive) {
      files.archive = join(dir, "项目.motion.zip");
      await save(page, "zip", 0, files.archive);
    }
    if (s.state !== "cancelled")
      Object.assign(s, { state: "done", percent: 100, files });
  } catch (e) {
    if (s.state !== "cancelled") {
      s.state = "failed";
      s.error ??= e.message.slice(0, 700);
    }
  } finally {
    clearTimeout(timer);
    await w.browser?.close().catch(() => {});
    if (created && s.state !== "done")
      await rm(dir, { recursive: true, force: true });
    await persist(s);
    work.delete(s.job);
  }
}
async function save(page, type, size, path) {
  const [d] = await Promise.all([
    page.waitForEvent("download", { timeout: 0 }),
    page.evaluate(([type, size]) => window.generate(type, size), [type, size]),
  ]);
  await d.saveAs(path);
}
export async function submit(kind, project, opts) {
  const { id, version, seconds, frames } = overview(project);
  if (opts.times?.some((t) => t >= seconds))
    throw Error("取样时间须小于项目时长 " + seconds + " 秒");
  const key = JSON.stringify([id, version, kind, opts]);
  for (const w of work.values())
    if (w.key === key && ["queued", "running"].includes(w.status.state))
      return { ...w.status };
  if (work.size >= 6) throw Error("已有六个任务，请等待或取消任务");
  const status = {
    job: randomUUID(),
    id,
    version,
    kind,
    state: "queued",
    percent: 0,
    seconds,
    frames,
  };
  const w = { key, status };
  work.set(status.job, w);
  await persist(status);
  queue = queue
    .then(() => execute(w, project, opts))
    .catch((e) => {
      status.state = "failed";
      status.error = e.message;
      console.error(e.message);
    });
  return { ...status };
}
export async function stop() {
  for (const id of work.keys()) await cancelJob(id);
  await queue;
}
