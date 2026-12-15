import { execFileSync, spawnSync } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  mkdir,
  mkdtemp,
  readFile,
  writeFile,
  readlink,
  rename,
  rm,
  readdir,
} from "node:fs/promises";
import { existsSync } from "node:fs";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

// 从收件人看到的压缩包开始，使用独立的个人目录与助手配置，避免接触开发者已有的服务。
const test = await mkdtemp(join(tmpdir(), "motion-receiver-")),
  home = join(test, "同事 甲"),
  config = join(home, ".codex");
const app = join(home, "Library/Application Support/MotionStudioMCP");
const download = join(test, "收到的文件");
const data = join(home, "Movies/动效助手");
const zip = join(import.meta.dirname, "../packages/MotionStudio-Mac.zip");
const codex = process.env.CODEX_BIN || "codex";
const env = { ...process.env, HOME: home, CODEX_HOME: config };
delete env.MOTION_HOME;
const cli = (...args) =>
  execFileSync(codex, ["mcp", ...args], { env, cwd: home, encoding: "utf8" });
const setup = (remove = false, input = "", expected = 0) => {
  const script = join(
    download,
    "动效助手",
    remove ? "卸载.command" : "双击安装.command",
  );
  const r = spawnSync(script, [], {
    input,
    encoding: "utf8",
    env: { ...env, PATH: "/usr/bin:/bin:/usr/sbin:/sbin" },
    cwd: home,
    timeout: 150000,
  });
  if (r.status !== expected)
    throw Error([r.error, r.status, r.stderr, r.stdout].join(" "));
  return r.stdout + r.stderr;
};
const get = () => JSON.parse(cli("get", "motion_studio", "--json")).transport;
try {
  await mkdir(config, { recursive: true });
  execFileSync("/usr/bin/ditto", ["-x", "-k", zip, download]);
  cli("add", "keep_other", "--", "/usr/bin/true");
  cli("add", "motion_studio", "--", "/usr/bin/false");
  for (const remove of [false, true])
    assert.match(setup(remove, "y\n", 1), /保留现有配置/);
  assert.equal(get().command, "/usr/bin/false");
  assert(!existsSync(app));
  cli("remove", "motion_studio");
  console.log("同名冲突与其他服务保护通过");
  const archive = join(download, "动效助手/payload/engine.tar.gz");
  const original = await readFile(archive);
  await writeFile(archive, original.subarray(1));
  assert.match(setup(false, "", 1), /安装包内容不完整/);
  await writeFile(archive, original);
  assert(
    !JSON.parse(cli("list", "--json")).some((x) => x.name === "motion_studio"),
  );
  console.log("损坏包拦截通过");
  console.log(setup());
  const before = await readlink(join(app, "current"));
  const trial = join(data, "输出", "动效助手 · 试看片.mp4");
  const meta = JSON.parse(
    execFileSync("ffprobe", [
      "-v",
      "error",
      "-show_streams",
      "-of",
      "json",
      trial,
    ]),
  ).streams[0];
  assert.deepEqual(
    [meta.width, meta.height, meta.nb_frames],
    [360, 480, "180"],
  );
  const sentinel = join(data, "素材", "保留.txt");
  await writeFile(sentinel, "test");
  assert.match(setup(), /已是当前版本/);
  assert.equal(await readlink(join(app, "current")), before);
  assert.equal(
    (await readdir(app)).filter((f) => f.startsWith("build-")).length,
    1,
  );
  console.log("重复运行及试片验证通过");
  // 模拟上一版的构建标识，检验稳定的启动路径和原位更新。
  await writeFile(join(app, before, ".build"), "old");
  const command = get();
  assert.match(setup(), /已完成安装/);
  assert.notEqual(await readlink(join(app, "current")), before);
  assert.deepEqual(get(), command);
  await rename(download, download + ".moved");
  const client = new Client({ name: "installer-test", version: "1.0.0" });
  try {
    await client.connect(
      new StdioClientTransport({
        command: command.command,
        args: command.args,
        cwd: home,
        env: { HOME: home, PATH: "/usr/bin:/bin:/usr/sbin:/sbin" },
      }),
    );
    const call = async (name, args = {}) => {
      const r = await client.callTool({ name, arguments: args });
      if (r.isError) throw Error(r.content[0].text);
      return r.structuredContent;
    };
    const a = await call("list_assets");
    assert.equal(a.input, join(data, "素材"));
    assert.equal((await call("find_motion")).library, 313);
    const { id, version } = await call("create_project", {
      title: "验证",
      fps: 30,
      ratio: "1:1",
      shots: [
        {
          preset: "Roll 01",
          seconds: 1,
          media: a.items.map((item) => item.id),
        },
      ],
    });
    const { job } = await call("render_project", { id, version, size: 720 });
    const done = await call("get_job", { job, waitSeconds: 15 });
    assert.equal(done.state, "done", done.error);
    execFileSync("unzip", ["-t", done.files.archive]);
    assert(existsSync(done.files.video));
  } finally {
    await client.close();
  }
  console.log("升级、移动安装包后从注册配置连接和导出项目包通过");
  await rename(download + ".moved", download);
  assert.match(setup(true, "n\n"), /已取消/);
  assert.match(setup(true, "y\n"), /已卸载/);
  assert(!existsSync(app));
  assert.equal(await readFile(sentinel, "utf8"), "test");
  assert(existsSync(trial));
  assert(existsSync(join(data, ".工作区", "projects")));
  assert.deepEqual(
    JSON.parse(cli("list", "--json")).map((x) => x.name),
    ["keep_other"],
  );
  console.log("取消卸载、正式卸载及保留素材、草稿、成片和其他服务通过");
} finally {
  await rm(test, { recursive: true, force: true });
}
