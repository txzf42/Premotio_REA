// 从任意目录通过实际标准输入输出协议，使用隔离的临时数据校验打包后的服务。
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { join } from "node:path";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { setTimeout as wait } from "node:timers/promises";
const home = await mkdtemp(join(tmpdir(), "motion-check-"));
const client = new Client({ name: "motion-install-check", version: "1.0.0" });
async function call(name, args = {}) {
  const result = await client.callTool({ name, arguments: args });
  if (result.isError) throw Error(result.content[0].text);
  return result.structuredContent;
}
try {
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [join(import.meta.dirname, "server.mjs")],
      cwd: home,
      env: { MOTION_HOME: home },
    }),
  );
  const tools = await client.listTools(),
    library = await call("find_motion", { limit: 1 });
  if (tools.tools.length !== 13 || library.library !== 313)
    throw Error("工具或预设缺失");
  const { items } = await call("list_assets", { keyword: "@demo/" });
  if (items.length !== 9) throw Error("缺少内置示例素材");
  const media = items.slice(0, 6).map((a) => a.id);
  const shots = ["Grid 02", "Filmstrip 02", "Coverflow 01"].map(
    (preset, i) => ({
      preset,
      seconds: 2,
      media,
      transition: i ? "Crossfade" : "Cut",
      params: i ? { Count: i === 1 ? 3 : 4 } : {},
    }),
  );
  const { id, version } = await call("create_project", {
    title: "安装试片",
    fps: 30,
    ratio: "3:4",
    shots,
  });
  const { job } = await call("preview_project", { id, version, clip: true });
  for (;;) {
    const result = await call("get_job", { job, waitSeconds: 5 });
    if (result.state === "done") {
      const data = await readFile(result.files.video);
      if (data.length < 1000 || data.toString("ascii", 4, 8) !== "ftyp")
        throw Error("视频校验失败");
      await writeFile(process.argv[2], data, { flag: "wx" });
      break;
    }
    if (!["running", "queued"].includes(result.state))
      throw Error(result.error || "试渲染中止");
    await wait(100);
  }
  console.log("✓ 13 个工具、313 个预设和 6 秒试渲染通过");
} finally {
  await client.close();
  await rm(home, { recursive: true, force: true });
}
