import { ids, count } from "./catalog.mjs";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
import { createServer } from "vite";
import {
  ZipReader,
  Uint8ArrayReader,
  TextWriter,
  Uint8ArrayWriter,
} from "@zip.js/zip.js";

// 两个独立浏览器上下文之间只传递下载的文件，不共享缓存和本地数据库。
const server = await createServer({
  server: { host: "127.0.0.1", port: 0, hmr: false },
  logLevel: "error",
});
let browser;
const errors = [];
const button = (p, name) =>
  p.getByRole("button", { name, exact: true }).first();
const click = (p, name) => button(p, name).click();
const saved = (p) => p.locator('.local[title="Saved"]').waitFor();
const title = (p) => p.getByLabel("Project name", { exact: true });
async function open(url) {
  const p = await browser.newPage({
    locale: "en-US",
    viewport: { width: 1440, height: 900 },
  });
  p.setDefaultTimeout(12000);
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(url);
  await p.locator(".shelf").waitFor();
  return p;
}
async function choose(p, name, files) {
  const picker = p.waitForEvent("filechooser");
  await click(p, name);
  await (await picker).setFiles(files);
}
async function download(p, name) {
  const event = p.waitForEvent("download");
  await click(p, name);
  const d = await event;
  return {
    name: d.suggestedFilename(),
    mimeType: "application/zip",
    buffer: await readFile(await d.path()),
  };
}
async function unpack(file) {
  const reader = new ZipReader(new Uint8ArrayReader(file.buffer));
  try {
    const entries = await reader.getEntries();
    const meta = JSON.parse(
      await entries
        .find((e) => e.filename === "project.json")
        .getData(new TextWriter()),
    );
    assert.equal(meta.assets.length, entries.length - 1);
    const files = await Promise.all(
      meta.assets.map(async (a) =>
        Buffer.from(
          await entries
            .find((e) => e.filename === a.path)
            .getData(new Uint8ArrayWriter(), { checkSignature: true }),
        ),
      ),
    );
    return { ...meta, files };
  } finally {
    await reader.close();
  }
}
try {
  await server.listen();
  const url = server.resolvedUrls.local[0];
  browser = await chromium.launch({ channel: "chrome" });
  const a = await open(url + "?demo=100");
  await click(a, "Pause");
  await click(a, "Project menu");
  const sample = await download(a, "Export project");
  const full = await unpack(sample);
  assert.equal(full.project.shots.length, 100);
  assert.equal(full.assets.length, 9);
  assert.deepEqual(full.files[0], await readFile("public/samples/1.jpg"));
  await click(a, "Projects");
  await click(a, "New project");
  await title(a).fill("界面试片");
  await click(a, "1:1");
  await saved(a);
  // 在浏览器生成短视频，在内存生成单声道音轨，不依赖外部媒体服务。
  const video = await a.evaluate(async () => {
    const c = document.createElement("canvas");
    c.width = c.height = 80;
    const ctx = c.getContext("2d"),
      stream = c.captureStream(20);
    const rec = new MediaRecorder(stream, { mimeType: "video/webm" });
    const chunks = [];
    rec.ondataavailable = (e) => chunks.push(e.data);
    const complete = new Promise((r) => (rec.onstop = r));
    rec.start();
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = "rgb(" + i * 35 + ",100,200)";
      ctx.fillRect(0, 0, 80, 80);
      await new Promise((r) => setTimeout(r, 55));
    }
    rec.stop();
    await complete;
    stream.getTracks().forEach((t) => t.stop());
    return Array.from(new Uint8Array(await new Blob(chunks).arrayBuffer()));
  });
  const wav = Buffer.alloc(16044);
  wav.write("RIFF");
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8000, 24);
  wav.writeUInt32LE(16000, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(16000, 40);
  const image = async (n) => ({
    name: "样例" + n + ".svg",
    mimeType: "image/svg+xml",
    buffer: await readFile("public/showcase/" + n + ".svg"),
  });
  await click(a, "Media");
  await choose(a, "Upload media", [
    await image(1),
    { name: "clip.webm", mimeType: "video/webm", buffer: Buffer.from(video) },
  ]);
  await a.locator(".inspector video").first().waitFor({ state: "attached" });
  await saved(a);
  await click(a, "Background");
  await a
    .locator(".inspector .seg")
    .getByRole("button", { name: "Media", exact: true })
    .click();
  await choose(a, "Choose image", await image(2));
  await a.waitForFunction(
    () => document.querySelector(".library .title small").textContent === "3",
  );
  await saved(a);
  await click(a, "Overlays");
  await choose(a, "Logo", await image(3));
  await button(a, "Remove logo").waitFor({ state: "attached" });
  await click(a, "Text");
  await a.locator(".overlay textarea").fill("测试 • Archive");
  await choose(a, "Add sound", {
    name: "test.wav",
    mimeType: "audio/wav",
    buffer: wav,
  });
  await button(a, "Remove sound").waitFor({ state: "attached" });
  await saved(a);
  await click(a, "Trim");
  await a.getByRole("slider", { name: "Out", exact: true }).press("Home");
  await click(a, "Done");
  await click(a, "Duplicate shot");
  await saved(a);
  await click(a, "Projects");
  const file = await download(a, "Export project · 界面试片");
  assert.equal(file.name, "界面试片.motion.zip");
  const original = await unpack(file);
  assert.equal(original.assets.length, 5);
  assert.equal(original.project.shots.length, 2);
  assert.deepEqual(
    original.project.shots[0].media,
    original.project.shots[1].media,
  );
  assert.deepEqual(original.files, [
    (await image(1)).buffer,
    Buffer.from(video),
    (await image(2)).buffer,
    (await image(3)).buffer,
    wav,
  ]);
  await a.close();
  const b = await open(process.env.STUDIO_TEST_TARGET || url);
  await click(b, "Projects");
  await choose(b, "Import project", file);
  await saved(b);
  await b.reload();
  await saved(b);
  assert.equal(await title(b).inputValue(), "界面试片");
  assert.equal(await b.locator(".track .slot").count(), 2);
  assert.equal(await button(b, "1:1").getAttribute("aria-pressed"), "true");
  await click(b, "Export");
  const restored = await unpack(await download(b, "Export project with media"));
  assert.deepEqual(restored.files, original.files);
  for (const key of [
    "shots",
    "texts",
    "logo",
    "sound",
    "ratio",
    "fps",
    "volume",
  ])
    assert.deepEqual(restored.project[key], original.project[key]);
  await click(b, "Export");
  const film = await download(b, "Export MP4");
  assert.ok(film.buffer.length > 500);
  await click(b, "Project menu");
  await choose(b, "Import project", file);
  await b.locator(".toast").filter({ hasText: "Project imported" }).waitFor();
  assert.equal(await title(b).inputValue(), "界面试片 2");
  const corrupt = Buffer.from(file.buffer);
  const offset = corrupt.indexOf(wav);
  assert.ok(offset > 0);
  corrupt[offset + 100] ^= 1;
  await click(b, "Projects");
  await choose(b, "Import project", { ...file, buffer: corrupt });
  await b.locator(".toast").filter({ hasText: "Could not import" }).waitFor();
  assert.equal(await b.locator(".project").count(), 2);
  assert.equal(await title(b).inputValue(), "界面试片 2");
  await choose(b, "Import project", sample);
  await b.locator(".shelf").waitFor();
  assert.equal(await b.locator(".track .slot").count(), 100);
  // 用仓库中原有的十二镜头示例包检查旧版兼容性，再往返全部新增编号。
  await click(b, "Projects");
  await choose(b, "Import project", "previews/产品界面精选.motion.zip");
  await b.locator(".shelf").waitFor();
  assert.equal(await b.locator(".track .slot").count(), 12);
  const c = await open(url + "?demo=all");
  await click(c, "Pause");
  await click(c, "Project menu");
  const bundle = await download(c, "Export project");
  const all = await unpack(bundle);
  assert.deepEqual(
    all.project.shots.map((s) => s.presetId),
    ids,
  );
  assert.equal(all.assets.length, 9);
  await click(b, "Projects");
  await choose(b, "Import project", bundle);
  await b.locator(".shelf").waitFor();
  assert.equal(await b.locator(".track .slot").count(), count);
  await c.close();
  assert.deepEqual(errors, []);
  console.log(
    "项目包跨浏览器导入、100 镜头素材去重、混合素材逐字节核对、刷新后重新导出视频、同名保护和损坏包拦截通过",
  );
} finally {
  await browser?.close();
  await server.close();
}
