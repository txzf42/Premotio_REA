import { ids as scheduled } from "./catalog.mjs";
import { chromium } from "playwright";
import { createServer } from "vite";
import assert from "node:assert/strict";

// 独立端口和临时浏览器档案，避免接触用户的工作台存档。
const server = await createServer({
  server: { host: "127.0.0.1", port: 0, hmr: false },
  logLevel: "error",
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ channel: "chrome" });
  const page = await browser.newPage({
    locale: "en-US",
    viewport: { width: 1440, height: 900 },
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(server.resolvedUrls.local[0]);
  const result = await page.evaluate(async (expected) => {
    const m = await import("/src/model.js");
    const r = await import("/src/renderer.js");
    const doc = m.blank();
    const c = document.createElement("canvas");
    const ctx = c.getContext("2d", { willReadFrequently: true });
    c.width = 192;
    c.height = 256;
    const pixels = (t) => {
      r.draw(c, doc, t);
      return ctx.getImageData(0, 0, c.width, c.height).data;
    };
    await r.prepare(doc);
    if (
      JSON.stringify(m.names) !== JSON.stringify(expected) ||
      Object.keys(m.categories).length !== 9
    )
      throw Error("预设或类别数量不正确");
    const issues = [];
    for (const name of m.names) {
      const shot = m.preset(name);
      if (
        m.label(shot) !== name ||
        !m.categories[
          Object.keys(m.categories).find((k) =>
            m.categories[k].includes(shot.name),
          )
        ]
      )
        throw Error(name + " 分类或编号错误");
      doc.shots = [shot];
      const start = pixels(0);
      const delta = (t) =>
        pixels(t).reduce((sum, x, i) => sum + Math.abs(x - start[i]), 0) /
        start.length;
      if (
        delta(shot.Duration) !== 0 ||
        // 快切预设每个切点（含首尾）都刻意换图。
        (shot.name === "Flicker"
          ? delta(shot.Duration - 0.00001) < 1
          : delta(shot.Duration - 0.00001) > 0.25) ||
        [0.325, 0.18, 0.547, 0.75].every((t) => delta(shot.Duration * t) < 1)
      )
        issues.push(
          name + " 循环接缝或运动异常 " + delta(shot.Duration - 0.00001),
        );
    }
    // 在各画幅下分别验证运动中段可见和跳转后画面可重现。
    let samples = 0;
    const expanded = new Set(m.names.slice(50));
    for (const ratio of m.ratios) {
      const [w, h] = ratio.split(":").map(Number);
      Object.assign(doc, { w, h, ratio });
      c.width = Math.round((144 * w) / Math.min(w, h));
      c.height = Math.round((144 * h) / Math.min(w, h));
      for (const id of m.names) {
        const shot = m.preset(id);
        doc.shots = [shot];
        // 交叠、停靠和循环接缝附近都要覆盖，避免只验证静止的起始构图。
        if (expanded.has(id)) {
          let visibleSamples = 0;
          for (const phase of [
            0, 0.021, 0.054, 0.088, 0.113, 0.135, 0.157, 0.172, 0.258, 0.43,
            0.68, 0.929,
          ]) {
            const frame = pixels(shot.Duration * phase);
            const visible = frame.some((v, i) => i % 4 !== 3 && v > 20);
            if (visible) visibleSamples++;
            else if (
              shot.Mode !== "Assemble" &&
              shot.name !== "Gravity" &&
              !(shot["Build in / out"] && phase < 0.135)
            )
              issues.push(id + " 在 " + ratio + " 进度 " + phase + " 出现空帧");
            samples++;
          }
          if (visibleSamples < 4)
            issues.push(id + " 在 " + ratio + " 可见取样不足");
        }
        const t = shot.Duration * 0.348;
        const a = pixels(t);
        pixels(shot.Duration * 0.097);
        const b = pixels(t);
        if (
          !a.some((v, i) => i % 4 !== 3 && v > 20) ||
          a.some((v, i) => Math.abs(v - b[i]) > 2)
        )
          issues.push(id + " 在 " + ratio + " 画面为空或回放不一致");
      }
    }
    // 直接核对世界坐标中的停靠位置和取图顺序，避免只检查画面非空却漏掉错误素材。
    const { motion } = await import("/src/motions.js");
    const { trail } = await import("/src/trails.js");
    function cards(shot, u, render = motion) {
      const found = [];
      render(shot, {
        u,
        phase: u,
        n: shot.Count || shot.media.length,
        W: 1080,
        H: 1440,
        sign: shot.Direction === "Reverse" ? -1 : 1,
        view: () => {},
        ratio: () => 0.707,
        card: (i, x, y, w, h, options = {}) => {
          if (
            ![i, x, y, w, h, ...Object.values(options).flat()].every(
              (v) => typeof v !== "number" || Number.isFinite(v),
            )
          )
            throw Error(shot.presetId + " 出现无效投影参数");
          found.push({ i, x, y, w, h, ...options });
        },
      });
      return found;
    }
    const tour = m.preset("Tour 05");
    for (const direction of ["Forward", "Reverse"]) {
      tour.Direction = direction;
      for (let i = 0; i < 5; i++) {
        const focus = cards(tour, i / 5).find(
          (a) => Math.hypot(a.x, a.y, a.z) < 0.0001,
        );
        if (focus?.i !== (direction === "Forward" ? i : (5 - i) % 5))
          throw Error("五站远游停靠素材顺序有误");
      }
    }
    const collage = m.preset("Collage 01");
    for (let i = 0; i < collage.route.length; i++) {
      const layout = cards(collage, i / collage.route.length);
      if (!layout.some((a) => a.i === i && Math.hypot(a.x, a.y) < 0.0001))
        throw Error("纵深拼贴停靠时偏离指定卡片");
    }
    const blades = cards(m.preset("Carousel 3D 18"), 0);
    const leaf = blades.find(
      (a) =>
        Math.abs(
          a.z -
            (335 * Math.sin((2 * Math.PI) / 3) +
              75 * Math.cos((2 * Math.PI) / 3)),
        ) < 0.001 && a.x < 0,
    );
    if (leaf?.i % 9 !== 8) throw Error("倒转叶片取图错误");
    const pop = m.preset("Mosaic 03");
    if (
      !cards(pop, 0).some((a) => a.i === 0) ||
      !cards(pop, 0.5).some((a) => a.i === 12)
    )
      throw Error("跳动拼图未错峰换图");
    // 波形是开曲线，末端采样不能越界。其他路径也覆盖卡片数上下限。
    for (const Path of m.options.Path)
      for (const Count of [2, 22, 40]) {
        const shot = { ...m.preset("Trail 04"), Path, Count };
        if (!cards(shot, 0.187, trail).length)
          throw Error(Path + " 缺失拖尾卡片");
      }
    // 用渐变图检测背面倒卷。绿色通道用于抵消曲面阴影，红色通道标记卡片。
    function poster(index, vertical) {
      const el = document.createElement("canvas");
      el.width = 354;
      el.height = 501;
      const g = el.getContext("2d");
      const gradient = g.createLinearGradient(
        0,
        0,
        vertical ? 0 : el.width,
        vertical ? el.height : 0,
      );
      gradient.addColorStop(0, "rgb(" + index * 80 + ",255,0)");
      gradient.addColorStop(1, "rgb(" + index * 80 + ",255,255)");
      g.fillStyle = gradient;
      g.fillRect(0, 0, el.width, el.height);
      return el.toDataURL();
    }
    let checks = 0;
    for (const vertical of [true, false]) {
      const s = m.preset(
        "Roll",
        [0, 1, 2].map((i) => poster(i, vertical)),
      );
      s["Lane runs"] = vertical ? "Vertical" : "Horizontal";
      doc.shots = [s];
      await r.prepare(doc);
      for (const ratio of m.ratios) {
        const [w, h] = ratio.split(":").map(Number);
        Object.assign(doc, { w, h, ratio });
        const W = (c.width = Math.round((192 * w) / Math.min(w, h)));
        const H = (c.height = Math.round((192 * h) / Math.min(w, h)));
        // 三张标记图跑满一轮，保持每张海报与默认九张时的移动时长相同。
        s.Duration = 16 / 3;
        for (let f = 0; f < Math.round(s.Duration * doc.fps); f++) {
          const p = pixels(f / doc.fps);
          const where = ratio + " " + s["Lane runs"] + " 第 " + f + " 帧";
          const sample = (x, y) => 4 * (y * W + x);
          for (let x = 0; x < W; x++) {
            if (p[sample(x, 0) + 1] || p[sample(x, H - 1) + 1])
              throw Error(where + " 上下裁切");
          }
          for (let y = 0; y < H; y++) {
            if (p[sample(0, y) + 1] || p[sample(W - 1, y) + 1])
              throw Error(where + " 左右裁切");
          }
          let prev = -1,
            last = -1,
            seen = 0;
          for (let j = 0; j < (vertical ? H : W); j++) {
            const k = vertical ? sample(W >> 1, j) : sample(j, H >> 1);
            const g = p[k + 1];
            if (g < 90) continue;
            const id = Math.round((p[k] * 255) / g / 80);
            const value = p[k + 2] / g;
            if (id === prev && value < last - 0.025)
              throw Error(where + " 曲面贴图反向");
            // 原站横向卷轴从左往右递增，竖向从上往下递减。
            const next = (prev + (vertical ? 2 : 1)) % 3;
            if (prev !== -1 && id !== prev && id !== next)
              throw Error(where + " 卡片遮挡顺序错误");
            prev = id;
            last = value;
            seen++;
          }
          if (!seen) throw Error(where + " 空帧");
          checks++;
        }
      }
    }
    if (issues.length) throw Error(issues.join(" / "));
    return { templates: m.names.length, checks, samples };
  }, scheduled);
  // 通过实际模板库逐个应用，确保同一系列的编号不会互相覆盖。
  const ids = await page.evaluate(
    async () => (await import("/src/model.js")).names,
  );
  const search = page.getByPlaceholder("Search presets");
  for (const id of ids) {
    await search.fill(id);
    const card = page.locator(".shelf .tile > button:first-child");
    await card.click({ timeout: 4000 });
    assert.ok(
      (await page.locator(".panelHead").innerText()).includes(id + ","),
      id,
    );
    assert.equal(
      await page.locator(".resetDot").count(),
      0,
      id + " 默认状态出现重置圆点",
    );
  }
  // 不同系列使用同名数值、开关与选项，重置时必须取当前编号的真实初始值。
  for (const [id, field] of [
    ["Paper 02", "Curl"],
    ["Globe 04", "Front size"],
    ["Spiral 05", "Coils"],
    ["Rings 02", "Depth gap"],
    ["Juggle 02", "Throw height"],
  ]) {
    await search.fill(id);
    await page.locator(".shelf .tile > button:first-child").click();
    const input = page.getByRole("slider", { name: field, exact: true });
    const initial = await input.inputValue();
    await input.press("ArrowLeft");
    assert.notEqual(await input.inputValue(), initial, id);
    await page.getByTitle("Reset " + field, { exact: true }).click();
    assert.equal(await input.inputValue(), initial, id);
    assert.equal(await page.locator(".resetDot").count(), 0);
  }
  // 两个参数先后改动，重置其中一个后，其余数值和撤销历史必须保留。
  await search.fill("Marquee 02");
  await page.locator(".shelf .tile > button:first-child").click();
  await page.getByRole("button", { name: "Camera", exact: true }).click();
  const angle = page.getByRole("slider", { name: "Angle", exact: true });
  const shift = page.getByRole("slider", { name: "Shift X", exact: true });
  const before = await angle.inputValue();
  await angle.press("ArrowLeft");
  await shift.press("ArrowRight");
  const changed = await shift.inputValue();
  assert.equal(await page.locator(".resetDot").count(), 2);
  await page.getByTitle("Reset Angle", { exact: true }).click();
  assert.equal(await angle.inputValue(), before);
  assert.equal(await shift.inputValue(), changed);
  assert.equal(await page.locator(".resetDot").count(), 1);
  await page.getByTitle("Reset Shift X", { exact: true }).click();
  assert.equal(await page.locator(".resetDot").count(), 0);
  await page.keyboard.press("Control+z");
  assert.equal(await shift.inputValue(), changed);
  await page.goto(server.resolvedUrls.local[0] + "?demo=second");
  await page
    .getByTitle("Pause", { exact: true })
    .first()
    .click({ timeout: 6000 });
  assert.equal(
    await page.locator(".library .title small").innerText(),
    String(scheduled.length),
  );
  await page
    .locator(".cats")
    .getByRole("button", { name: "51–100", exact: true })
    .click();
  assert.equal(await page.locator(".shelf .tile").count(), 50);
  for (const [key, title, size] of [
    ["third", "101–180", 80],
    ["fourth", "181–250", 70],
    ["fifth", "251–313", 63],
    ["50", null, 50],
  ]) {
    if (title && Number(title.split("–")[1]) > scheduled.length) continue;
    await page.goto(server.resolvedUrls.local[0] + "?demo=" + key);
    await page.getByTitle("Pause", { exact: true }).first().click();
    assert.equal(await page.locator(".track .slot").count(), size);
    if (title) {
      await page
        .locator(".cats")
        .getByRole("button", { name: title, exact: true })
        .click();
      assert.equal(await page.locator(".shelf .tile").count(), size);
    }
  }
  await page.goto(server.resolvedUrls.local[0] + "?demo=ui");
  await page
    .getByTitle("Pause", { exact: true })
    .first()
    .click({ timeout: 6000 });
  assert.equal(
    await page.locator(".library .title small").innerText(),
    String(scheduled.length),
  );
  await page
    .locator(".cats")
    .getByRole("button", { name: "UI picks", exact: true })
    .click();
  assert.equal(await page.locator(".shelf .tile").count(), 12);
  await search.fill("分屏");
  assert.match(await page.locator(".shelf").innerText(), /Bento 01/);
  assert.deepEqual(errors, []);
  console.log(
    result.templates +
      " 套预设应用与循环、产品界面精选、单项重置、扩展批次 " +
      result.samples +
      " 帧画幅抽样及 " +
      result.checks +
      " 帧卷轴遮挡与边界检查通过",
  );
} finally {
  await browser?.close();
  await server.close();
}
