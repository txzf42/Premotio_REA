import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { names } from "../src/model.js";

// 只验证公开静态页面，不读取或发送本地用户素材。
const base = new URL(process.argv[2] || "http://127.0.0.1:3015");
assert(["127.0.0.1", "y1uklmlbkuk8.meoo.fun"].includes(base.hostname));
const dev = base.port === "3015";
const html = dev ? null : await readFile("dist/index.html", "utf8");
if (!dev) {
  for (const path of await readdir("dist", { recursive: true })) {
    assert(
      /^(index\.html|fonts\.json|assets|showcase|showcase\/[1-9]\.svg|assets\/[\w.-]+\.(?:woff2|css|js|wasm))$/.test(
        path,
      ),
      path,
    );
  }
}
const b = await chromium.launch({ channel: "chrome" });
try {
  const p = await b.newPage({
    locale: "en-US",
    viewport: { width: 1440, height: 900 },
  });
  p.setDefaultTimeout(18000);
  const errors = [],
    requests = new Set();
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("request", (r) => requests.add(new URL(r.url()).pathname));
  const res = await p.goto(new URL("/?demo=all", base).href, {
    waitUntil: "domcontentloaded",
  });
  assert.equal(res.status(), 200);
  if (!dev) {
    const entry = html.match(/src="([^"]+\.js)"/)[1];
    assert(
      (await res.text()).includes(entry),
      "网页入口与本机待发布版本不一致",
    );
    console.log(entry);
  }
  await p.getByTitle("Pause", { exact: true }).first().click();
  assert.equal(await p.locator(".library .title small").innerText(), "313");
  const tiles = p.locator(".shelf .tile");
  assert.equal(await tiles.count(), 44);
  assert.equal(await p.locator(".track .slot").count(), 313);
  const search = p.getByPlaceholder("Search presets");
  for (const id of [names[100], names[200], names[250], names.at(-1)]) {
    await search.fill(id);
    await p.locator(".shelf .tile > button:first-child").click();
    assert((await p.locator(".panelHead").innerText()).includes(id + ","));
    await p.waitForFunction(
      () => document.querySelector(".stage canvas")?.toDataURL().length > 18000,
    );
  }
  assert(![...requests].some((x) => x.includes("/samples/")));
  assert.equal(
    [...requests].filter((x) => x.startsWith("/showcase/")).length,
    9,
  );
  assert.deepEqual(errors, []);
  console.log(
    base.origin,
    "313 镜头、44 系列、9 张自制示例、跨批次切换通过",
    res.headers()["x-frame-options"] ?? "允许嵌入",
  );
} finally {
  await b.close();
}
