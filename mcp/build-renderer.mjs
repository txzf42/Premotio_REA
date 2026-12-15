import { build } from "vite";
import { join, extname } from "node:path";
import { readFile } from "node:fs/promises";
import { root } from "./store.mjs";

// 在内存中构建和拦截加载。渲染进程不启动网站，也不连接日常浏览器。
export async function bundle() {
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
