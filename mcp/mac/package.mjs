// 在维护者的电脑上打包。接收方无需仓库、编译器、网络或管理员权限。
import { execFileSync } from "node:child_process";
import {
  copyFile,
  cp,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { createHash } from "node:crypto";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { bundle } from "../build-renderer.mjs";
import { root } from "../store.mjs";
import assert from "node:assert/strict";

const here = import.meta.dirname,
  base = join(root, "mcp"),
  out = join(base, "packages");
const runtime = "node-v22.24.0.pkg";
const expected =
  "b6997016a18ab6921f48a2fcc1a9cf3740529208fa822fffbd4c017c02ac60ae";
const hash = async (file) =>
  createHash("sha256")
    .update(await readFile(file))
    .digest("hex");
const run = (cmd, args, cwd = root) =>
  execFileSync(cmd, args, {
    cwd,
    stdio: "inherit",
    env: { ...process.env, COPYFILE_DISABLE: "1" },
  });
const temp = await mkdtemp(join(tmpdir(), "motion-kit-"));
const kit = join(temp, "动效助手"),
  payload = join(kit, "payload"),
  engine = join(temp, "engine");
const archive = join(payload, "engine.tar.gz");
const zip = join(out, "MotionStudio-Mac.zip");
try {
  await mkdir(out, { recursive: true });
  await mkdir(payload, { recursive: true });
  await mkdir(join(engine, "mcp"), { recursive: true });
  await mkdir(join(engine, "src"));
  await mkdir(join(engine, "licenses"));
  const pkg = process.argv[2] ? resolve(process.argv[2]) : join(out, runtime);
  if (!process.argv[2] && (await hash(pkg).catch(() => null)) !== expected) {
    run("/usr/bin/curl", [
      "--fail",
      "--show-error",
      "--location",
      "--proto",
      "=https",
      "--max-time",
      "240",
      "-o",
      pkg,
      "https://nodejs.org/dist/v22.24.0/" + runtime,
    ]);
  }
  assert.equal(await hash(pkg), expected, "官方运行环境的文件校验失败");
  const expanded = join(temp, "expanded");
  run("/usr/sbin/pkgutil", ["--expand-full", pkg, expanded]);
  await copyFile(
    join(expanded, runtime, "Payload/usr/local/bin/node"),
    join(payload, "node"),
  );
  run("/usr/bin/codesign", [
    "--verify",
    "--strict",
    "--all-architectures",
    '-R=anchor apple generic and certificate leaf[subject.OU] = "HX7739G8FX"',
    join(payload, "node"),
  ]);
  await copyFile(
    join(expanded, "Resources/license.rtf"),
    join(engine, "licenses/node.rtf"),
  );
  // 按清单收集程序和参数，不复制工作台、原站对照素材、环境变量或草稿。
  const demos = join(engine, "public", "showcase");
  await mkdir(demos, { recursive: true });
  for (let n = 1; n <= 9; n++) {
    const file = n + ".svg";
    await copyFile(join(root, "public", "showcase", file), join(demos, file));
  }
  for (const name of [
    "server.mjs",
    "model.mjs",
    "jobs.mjs",
    "store.mjs",
    "package.json",
  ])
    await copyFile(join(base, name), join(engine, "mcp", name));
  for (const name of [
    "model.js",
    "catalog.json",
    "families.json",
    "zh.json",
    "preset-en.json",
    "ranges.json",
    "variants.json",
  ])
    await copyFile(join(root, "src", name), join(engine, "src", name));
  await writeFile(
    join(engine, "package.json"),
    JSON.stringify({ type: "module", private: true }),
  );
  const lock = JSON.parse(
    await readFile(join(base, "package-lock.json"), "utf8"),
  );
  const app = JSON.parse(
    await readFile(join(root, "package-lock.json"), "utf8"),
  );
  const libs = Object.keys(lock.packages).filter(
    (p) => p && !p.includes("/node_modules/"),
  );
  for (const path of [
    ...libs,
    "node_modules/playwright",
    "node_modules/playwright-core",
  ]) {
    const folder = join(libs.includes(path) ? base : root, path);
    const manifest = JSON.parse(
      await readFile(join(folder, "package.json"), "utf8"),
    );
    assert.equal(
      manifest.version,
      (lock.packages[path] ?? app.packages[path]).version,
      path + " 版本不符",
    );
    await cp(folder, join(engine, path), {
      recursive: true,
      filter: (p) => !/(^|\/)\.(?:env.*|bin|DS_Store|git|npmrc)$/.test(p),
    });
  }
  for (const name of [
    "three",
    "@zip.js/zip.js",
    "@fontsource-variable/inter",
    "matter-js",
    "idb-keyval",
    "mediabunny",
  ]) {
    await copyFile(
      join(
        root,
        "node_modules",
        name,
        name === "idb-keyval" ? "LICENCE" : "LICENSE",
      ),
      join(engine, "licenses", name.replace("/", "-") + ".txt"),
    );
  }
  // 提前编译渲染器，让安装版只读取打包时生成的内存资源表。
  const table = await bundle();
  const data = [...table].map(([url, { contentType, body }]) => [
    url,
    contentType,
    Buffer.from(body).toString("base64"),
  ]);
  await writeFile(
    join(engine, "mcp/build-renderer.mjs"),
    "export async function bundle(){return new Map(" +
      JSON.stringify(data) +
      '.map(([url,contentType,body])=>[url,{contentType,body:Buffer.from(body,"base64")}]))}',
  );
  await copyFile(join(here, "check.mjs"), join(engine, "mcp/check.mjs"));
  run("/usr/bin/tar", ["-czf", archive, "-C", engine, "."]);
  const digest = await hash(archive);
  const setup = (await readFile(join(here, "setup.mjs"), "utf8")).replace(
    "__PAYLOAD_SHA256__",
    digest,
  );
  await writeFile(join(payload, "setup.mjs"), setup);
  for (const [file, action] of [
    ["双击安装.command", "install"],
    ["卸载.command", "uninstall"],
  ]) {
    const script = (
      await readFile(join(here, "launcher.command"), "utf8")
    ).replace("__ACTION__", action);
    await writeFile(join(kit, file), script, { mode: 0o755 });
  }
  await copyFile(join(here, "快速上手.txt"), join(kit, "快速上手.txt"));
  run("/usr/bin/ditto", [
    "-c",
    "-k",
    "--norsrc",
    "--noextattr",
    "--keepParent",
    kit,
    zip,
  ]);
  await writeFile(
    zip + ".sha256",
    (await hash(zip)) + "  MotionStudio-Mac.zip\n",
  );
  console.log(zip);
} finally {
  await rm(temp, { recursive: true, force: true });
}
