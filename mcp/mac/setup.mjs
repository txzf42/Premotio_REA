import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream, existsSync, constants, accessSync } from "node:fs";
import {
  copyFile,
  mkdir,
  mkdtemp,
  readFile,
  readlink,
  rename,
  rm,
  symlink,
  writeFile,
  lstat,
  unlink,
} from "node:fs/promises";
import { createInterface } from "node:readline/promises";

const folder = import.meta.dirname,
  archive = join(folder, "engine.tar.gz");
const digest = "__PAYLOAD_SHA256__";
const home = homedir(),
  storage = join(home, "Movies", "动效助手");
const base = join(home, "Library", "Application Support", "MotionStudioMCP");
const marker = join(base, ".managed"),
  identity = "motion-studio-codex-v1";
const active = join(base, "current"),
  command = join(active, "node"),
  entry = join(active, "mcp/server.mjs");
const config = process.env.CODEX_HOME || join(home, ".codex");
const name = "motion_studio";
const appDirs = ["/Applications", join(home, "Applications")];
const candidates = [
  ...appDirs.flatMap((dir) =>
    ["Codex", "ChatGPT"].flatMap((app) =>
      [
        "codex-cli/bin/codex",
        "codex",
        "codex-cli/CodexCLI.app/Contents/MacOS/codex",
      ].map((file) => join(dir, app + ".app/Contents/Resources", file)),
    ),
  ),
  join(config, "packages/standalone/bin/codex"),
  join(home, ".codex/packages/standalone/bin/codex"),
  "/opt/homebrew/bin/codex",
  "/usr/local/bin/codex",
  ...(process.env.PATH || "")
    .split(":")
    .filter((d) => d.startsWith("/"))
    .map((d) => join(d, "codex")),
];
const codex = candidates.find((file) => {
  try {
    accessSync(file, constants.X_OK);
    return true;
  } catch {
    return false;
  }
});
const working = { encoding: "utf8", timeout: 20000, cwd: home };
function registration() {
  const r = spawnSync(codex, ["mcp", "get", name, "--json"], working);
  if (r.status === 0) return JSON.parse(r.stdout);
  if (
    r.status === 1 &&
    /No MCP server named ['"]motion_studio['"] found/.test(r.stderr)
  )
    return null;
  throw Error("无法读取 Codex 的配置。请先更新并启动一次 Codex，再重新安装。");
}
function owns(r) {
  const t = r?.transport;
  return (
    t?.type === "stdio" &&
    t.command === command &&
    t.args?.length === 1 &&
    t.args[0] === entry
  );
}
function configure(verb) {
  const args = verb === "add" ? ["--", command, entry] : [];
  execFileSync(codex, ["mcp", verb, name, ...args], working);
}
async function verify() {
  const h = createHash("sha256");
  for await (const chunk of createReadStream(archive)) h.update(chunk);
  if (h.digest("hex") !== digest)
    throw Error("安装包内容不完整，请重新获取压缩包。");
}
async function previous() {
  const target = await readlink(active).catch((e) => {
    if (e.code === "ENOENT") return null;
    throw e;
  });
  if (target && !/^build-[a-zA-Z0-9]{6}$/.test(target))
    throw Error("发现非安装器管理的程序目录，已停止。");
  return target;
}
async function activate(target, scratch) {
  if (!target) return unlink(active);
  const link = join(scratch, "link");
  await symlink(target, link);
  await rename(link, active);
}
async function install(existing) {
  await verify();
  const old = await previous(),
    scratch = await mkdtemp(join(base, "stage-"));
  const clip = join(scratch, "试看片.mp4");
  let switched = false,
    added = false,
    newVersion;
  try {
    console.log("正在验证预设和本机谷歌浏览器的视频编码能力…");
    const stage = join(scratch, "app");
    await mkdir(stage);
    execFileSync("/usr/bin/tar", ["-xzf", archive, "-C", stage]);
    await copyFile(process.execPath, join(stage, "node"));
    await writeFile(join(stage, ".build"), digest);
    try {
      execFileSync(join(stage, "node"), [join(stage, "mcp/check.mjs"), clip], {
        stdio: "inherit",
        timeout: 120000,
        cwd: scratch,
      });
    } catch {
      throw Error(
        "试渲染失败。请检查谷歌浏览器是否能正常使用，并查看上方错误。原有注册保持不变。",
      );
    }
    const input = join(storage, "素材"),
      output = join(storage, "输出");
    for (const dir of [storage, input, output]) {
      await mkdir(dir, { recursive: true, mode: 0o700 });
      if ((await lstat(dir)).isSymbolicLink())
        throw Error("请将动效助手目录设为本机普通文件夹。");
    }
    const trial = join(output, "动效助手 · 试看片.mp4");
    await copyFile(clip, trial, constants.COPYFILE_EXCL).catch((e) => {
      if (e.code !== "EEXIST") throw e;
    });
    const matches =
      old &&
      (await readFile(join(active, ".build"), "utf8").catch(() => null)) ===
        digest &&
      existsSync(command) &&
      existsSync(entry);
    if (!matches) {
      newVersion = await mkdtemp(join(base, "build-"));
      await rename(stage, newVersion);
      await activate(newVersion.slice(base.length + 1), scratch);
      switched = true;
    }
    const current = registration();
    if (current && !owns(current))
      throw Error("安装期间出现同名服务，已中止。");
    if (!current) {
      configure("add");
      added = true;
    }
    const result = registration();
    if (!owns(result) || !result.enabled)
      throw Error("Codex 未启用此服务，请检查公司的工具策略。");
    console.log(
      matches && existing
        ? "✓ 已是当前版本，配置检查通过"
        : "✓ 已完成安装并接入 Codex",
    );
    console.log(
      "请重新打开 Codex 并新建会话，发送下方这句话。\n\n用动效助手的前六张示例图制作 12 秒的产品演示，先给我关键帧和低清预览。\n",
    );
    console.log(
      "自己的图片和视频放入 " + input + "\n试看片和成片保存在 " + output,
    );
    if (process.stdout.isTTY) spawnSync("/usr/bin/open", [storage]);
  } catch (e) {
    if (added && owns(registration())) configure("remove");
    if (switched) await activate(old, scratch);
    if (newVersion) await rm(newVersion, { recursive: true, force: true });
    throw e;
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}
async function uninstall(existing) {
  if (!existsSync(marker) && !existing) {
    console.log("未安装，无需卸载。");
    return;
  }
  const prompt = createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  let answer;
  try {
    answer = await prompt.question(
      "卸载动效助手程序和注册？素材、草稿和输出将全部保留。输入 y 后回车确认。 ",
    );
  } finally {
    prompt.close();
  }
  if (answer.trim().toLowerCase() !== "y") {
    console.log("已取消。");
    return;
  }
  const live = registration();
  if (live && !owns(live)) throw Error("同名服务已变化，保留原样。");
  if (live) configure("remove");
  if (registration()) throw Error("注册尚未移除，程序已保留。");
  if (existsSync(marker)) {
    // 仅移除本安装器管理的构建，绝不删除影片目录或无关文件。
    const { readdir, rmdir } = await import("node:fs/promises");
    if (await previous()) await unlink(active);
    for (const file of await readdir(base)) {
      if (!/^build-[a-zA-Z0-9]{6}$/.test(file)) continue;
      const path = join(base, file);
      if (existsSync(join(path, ".build")))
        await rm(path, { recursive: true, force: true });
    }
    await unlink(marker);
    await rmdir(base).catch((e) => {
      if (e.code !== "ENOTEMPTY") throw e;
    });
  }
  console.log("✓ 已卸载。素材、草稿和成片仍在 " + storage);
}
async function main() {
  const action = process.argv[2];
  if (!["install", "uninstall"].includes(action))
    throw Error("只支持安装或卸载。");
  if (!codex)
    throw Error("未找到 Codex。请安装并启动一次 Codex，完成登录后再试。");
  const current = registration();
  if (current && !owns(current))
    throw Error(
      "已有其他来源的 motion_studio 服务，已保留现有配置。无需重复安装。",
    );
  if (existsSync(base)) {
    if (
      (await lstat(base)).isSymbolicLink() ||
      (await readFile(marker, "utf8").catch(() => null)) !== identity
    )
      throw Error("程序目录已被占用。为保护现有文件，未更改此目录。");
  }
  if (action === "uninstall") return uninstall(current);
  if (current && !current.enabled)
    throw Error("同名服务已禁用，已保留原设置。");
  if (
    !existsSync("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
  )
    throw Error("请先把谷歌浏览器安装到系统的应用程序目录，再双击安装。");
  if (!existsSync(base)) {
    await mkdir(base, { recursive: true, mode: 0o700 });
    await writeFile(marker, identity, { flag: "wx" });
  }
  return install(current);
}
main().catch((e) => {
  console.error("操作未完成。" + e.message);
  process.exitCode = 1;
});
