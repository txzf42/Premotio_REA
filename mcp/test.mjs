import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { mkdtemp, writeFile, copyFile, symlink, stat } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { names } from "../src/model.js";
import { compile, describe } from "./model.mjs";

const demo = process.argv.includes("--demo");
const dir = demo ? null : await mkdtemp(join(tmpdir(), "motion-local-"));
const command = demo
  ? JSON.parse(
      execFileSync("codex", ["mcp", "get", "motion_studio", "--json"], {
        encoding: "utf8",
      }),
    ).transport
  : {
      command: process.execPath,
      args: [join(import.meta.dirname, "server.mjs")],
    };
async function connect() {
  const c = new Client({ name: "local-check", version: "1.0.0" });
  await c.connect(
    new StdioClientTransport({
      command: command.command,
      args: command.args,
      cwd: tmpdir(),
      env: {
        HOME: process.env.HOME,
        PATH: process.env.PATH,
        TMPDIR: tmpdir(),
        ...(dir ? { MOTION_HOME: dir } : {}),
      },
    }),
  );
  return c;
}
let c = await connect();
const call = async (name, args = {}, bad = false) => {
  const r = await c.callTool({ name, arguments: args });
  if (bad) {
    assert.ok(r.isError, name + " 应拒绝无效请求");
    return;
  }
  if (r.isError) throw Error(name + " " + r.content[0].text);
  return r.structuredContent;
};
async function wait({ job }) {
  for (let i = 0; i < 35; i++) {
    const result = await call("get_job", { job, waitSeconds: 8 });
    console.log(result.kind, result.state, result.percent, result.error ?? "");
    if (["queued", "running"].includes(result.state)) continue;
    assert.equal(result.state, "done");
    for (const path of Object.values(result.files))
      assert.ok((await stat(path)).size > 500);
    return result;
  }
  throw Error("超时");
}
try {
  const tools = await c.listTools();
  assert.equal(tools.tools.length, 13);
  const media = [1, 2, 3, 4, 5, 6].map((n) => "@demo/" + n + ".svg");
  const { input, items } = await call("list_assets", { keyword: "@demo/" });
  assert.equal(items.length, 9);
  const spec = {
    title: "Tempo",
    ratio: "3:4",
    fps: 30,
    shots: [
      { preset: "Grid 02", seconds: 4, media },
      {
        preset: "Filmstrip 02",
        seconds: 3,
        transition: "Crossfade",
        media: [media[1], media[3], media[5]],
        params: { Count: 3 },
      },
      {
        preset: "Coverflow 01",
        seconds: 4,
        transition: "Crossfade",
        media,
        params: { Count: 4 },
      },
    ],
  };
  const found = await call("find_motion", { keyword: "横向画廊" });
  assert.equal(found.library, 313);
  assert.equal(found.items[0].id, "Coverflow 01");
  console.log("目录", found.library, tools.tools.length);
  if (!demo) {
    const ids = [];
    for (let offset = 0; offset < 313; offset += 50)
      ids.push(
        ...(await call("find_motion", { offset, limit: 50 })).items.map(
          (x) => x.id,
        ),
      );
    assert.deepEqual(ids, names);
    for (const id of ids) {
      const d = await call("describe_preset", { preset: id });
      assert.deepEqual(d, JSON.parse(JSON.stringify(describe(id))));
      compile({ ...spec, shots: [{ preset: id, media, seconds: d.seconds }] });
    }
    console.log("313 个参数表、默认草稿通过");
    const path = join(input, "用户界面.svg");
    await copyFile(join(import.meta.dirname, "../public/showcase/1.svg"), path);
    await symlink(path, join(input, "软链接.svg"));
    for (const patch of [
      { media: ["../a.jpg"] },
      { media: ["软链接.svg"] },
      { preset: "fake" },
      { params: { Count: 9999 } },
      { params: { name: "a" } },
      { params: { Duration: 3 } },
      { params: { join: "Push" } },
    ])
      await call(
        "create_project",
        { ...spec, shots: [{ ...spec.shots[2], transition: "Cut", ...patch }] },
        true,
      );
    spec.shots[0].media = ["用户界面.svg", ...media.slice(1)];
    spec.shots[2].media = spec.shots[0].media;
  }
  const { id, version } = await call("create_project", spec);
  if (dir) await writeFile(join(input, "用户界面.svg"), "同名已替换");
  const edit = {
    id,
    version,
    operations: [
      {
        action: "update",
        index: 2,
        changes: { seconds: 4, params: { Ease: "power3.inOut" } },
      },
    ],
  };
  const updated = await call("edit_project", edit);
  assert.equal(updated.seconds, 12);
  assert.equal(updated.frames, 360);
  const ref = { id, version: 2 };
  await call("edit_project", edit, true);
  const current = await call("get_project", ref);
  assert.equal(current.spec.shots[1].params.Count, 3);
  assert.deepEqual(current.spec.shots[0], spec.shots[0]);
  assert((await call("list_projects")).items.some((x) => x.id === id));
  const preview = await call("preview_project", { ...ref, clip: true });
  if (!demo) {
    const queued = await call("export_project", ref);
    assert.equal(
      (await call("cancel_job", { job: queued.job })).state,
      "cancelled",
    );
  }
  const sheet = await wait(preview);
  console.log(sheet.files);
  const video = await wait(
    await call("render_project", { ...ref, size: demo ? 1080 : 720 }),
  );
  console.log(JSON.stringify({ id, dir, ...video.files }));
  const probe = JSON.parse(
    execFileSync("ffprobe", [
      "-v",
      "error",
      "-of",
      "json",
      "-show_streams",
      video.files.video,
    ]),
  );
  const { width, height, nb_frames, codec_name } = probe.streams[0];
  assert.deepEqual(
    [width, height, nb_frames, codec_name],
    [demo ? 1080 : 720, demo ? 1440 : 960, "360", "h264"],
  );
  const data = JSON.parse(
    execFileSync("unzip", ["-p", video.files.archive, "project.json"]),
  );
  assert.equal(data.assets.length, 6);
  assert.equal(data.project.shots[1].Duration, 4);
  await c.close();
  c = await connect();
  assert.equal((await call("get_job", { job: video.job })).state, "done");
  if (!demo) {
    const restored = await call("restore_project", {
      ...ref,
      restoreVersion: 1,
    });
    assert.equal(restored.seconds, 11);
    assert.equal(restored.version, 3);
    await wait(await call("export_project", { id, version: 3 }));
    const pending = await call("render_project", { id, version: 3 });
    await new Promise((r) => setTimeout(r, 550));
    assert.equal(
      (await call("cancel_job", { job: pending.job })).state,
      "cancelled",
    );
    // 用上一步导出的视频作输入，检查图片叠加、视频定位与独立配乐。
    await copyFile(video.files.video, join(input, "现场.mp4"));
    execFileSync("ffmpeg", [
      "-v",
      "error",
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=440:duration=0.5",
      join(input, "节拍.wav"),
    ]);
    const mixed = await call("create_project", {
      title: "混合素材",
      ratio: "9:16",
      fps: 60,
      shots: [
        {
          preset: "Roll 01",
          seconds: 1,
          media: ["现场.mp4", media[2]],
          background: media[3],
        },
      ],
      texts: [{ text: "测试标题", start: 0, end: 1, x: 50, y: 20, size: 64 }],
      logo: { id: media[2], x: 15, y: 15, size: 88 },
      sound: { id: "节拍.wav", volume: 0.15 },
    });
    const result = await wait(
      await call("render_project", { id: mixed.id, version: 1, size: 720 }),
    );
    const meta = JSON.parse(
      execFileSync("ffprobe", [
        "-v",
        "error",
        "-of",
        "json",
        "-show_streams",
        result.files.video,
      ]),
    );
    assert.equal(
      meta.streams.find((x) => x.codec_type === "audio").codec_name,
      "aac",
    );
    assert.equal(
      meta.streams.find((x) => x.codec_type === "video").nb_frames,
      "60",
    );
    assert.equal(
      JSON.parse(
        execFileSync("unzip", ["-p", result.files.archive, "project.json"]),
      ).assets.length,
      4,
    );
    console.log("混合素材、字幕、标志、配乐、竖屏 60 帧通过");
  }
  console.log("协议与视频测试通过");
} finally {
  await c.close();
}
