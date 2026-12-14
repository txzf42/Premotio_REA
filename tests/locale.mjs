import { count } from "./catalog.mjs";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createServer } from "vite";

// 用独立的浏览器存储验证语言设置和编辑状态，避免读写真实项目。
const server = await createServer({
  server: { host: "127.0.0.1", port: 0, hmr: false },
  logLevel: "error",
});
let browser;
try {
  await server.listen();
  const url = server.resolvedUrls.local[0];
  browser = await chromium.launch({ channel: "chrome" });
  const page = await browser.newPage({
    locale: "zh-CN",
    viewport: { width: 1440, height: 900 },
  });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(url);
  const button = (name) => page.getByRole("button", { name, exact: true });
  const slider = (name) => page.getByRole("slider", { name, exact: true });
  await button("模板库").first().waitFor();
  assert.equal(await page.locator("html").getAttribute("lang"), "zh-CN");
  const keys = await page.evaluate(async () => {
    const m = await import("/src/model.js"),
      { default: zh } = await import("/src/zh.json"),
      { default: en } = await import("/src/preset-en.json");
    const all = [
      ...Object.values(m.sections)
        .flat()
        .filter(Boolean)
        .flatMap((s) => s.split("|")),
      ...Object.keys(m.options),
      ...Object.values(m.options).flat(),
      ...m.transitions,
      ...Object.keys(m.categories),
    ];
    return {
      missing: [...new Set(all.filter((k) => !zh[k] && !m.ratios.includes(k)))],
      untranslated: m.names.filter((k) => !en[k]),
    };
  });
  assert.deepEqual(keys, { missing: [], untranslated: [] });
  const q = page.getByPlaceholder("搜索动效、编号或用途");
  await q.fill("Marquee 02");
  await page.locator(".shelf .tile > button:first-child").click();
  await button("相机").click();
  const orig = await slider("角度").inputValue();
  await slider("角度").press("ArrowLeft");
  const angle = await slider("角度").inputValue();
  await page.getByLabel("项目名称", { exact: true }).fill("Library");
  await button("缓动").click();
  const ease = page.getByRole("combobox", { name: "缓动" });
  await ease.selectOption("Bezier");
  await button("English").click();
  assert.equal(await slider("Angle").inputValue(), angle);
  assert.equal(
    await page.getByRole("combobox", { name: "Easing" }).inputValue(),
    "Bezier",
  );
  assert.equal(
    await page.getByLabel("Project name", { exact: true }).inputValue(),
    "Library",
  );
  await button("Reset Angle").click();
  assert.equal(await slider("Angle").inputValue(), orig);
  await page.reload();
  await page.getByPlaceholder("Search presets").waitFor();
  assert.equal(await page.locator("html").getAttribute("lang"), "en");
  await page.getByPlaceholder("Search presets").fill("横向弧墙");
  assert.match(await page.locator(".shelf").innerText(), /Wall 01/);
  await button("简体中文").click();
  await q.fill("Side arc");
  assert.match(await page.locator(".shelf").innerText(), /展示墙 01/);
  await page.getByTitle("导出", { exact: true }).click();
  assert.match(await page.locator(".modal").innerText(), /分辨率/);
  await button("关闭").click();
  await page.goto(url + "?demo=second");
  await page.getByTitle("暂停", { exact: true }).first().click();
  assert.equal(
    await page.locator(".library .title small").innerText(),
    String(count),
  );
  await page
    .locator(".cats")
    .getByRole("button", { name: "51–100", exact: true })
    .click();
  assert.equal(await page.locator(".shelf .tile").count(), 50);
  await page.locator('.track [aria-label="转场"]').first().click();
  assert.match(await page.locator(".inspector").innerText(), /交叉淡化/);
  await button("关闭").click();
  await page.goto(url);
  await button("简体中文").waitFor();
  // 各系列使用相同的参数组件，排查遗漏的英文标签和选项。
  for (const family of await page.evaluate(async () =>
    Object.values((await import("/src/model.js")).categories).flat(),
  )) {
    await q.fill(family + " 0");
    await page.locator(".shelf .tile > button:first-child").first().click();
    await page
      .locator(".inspector .fold[aria-expanded=false]")
      .evaluateAll((buttons) => buttons.forEach((b) => b.click()));
    const text = await page.locator(".inspector").textContent();
    assert.doesNotMatch(
      text.replace(/#[a-f0-9]{6}/gi, ""),
      /[A-Za-z]{2,}/,
      family + " 遗漏翻译 " + text,
    );
  }
  await q.fill("Grid 08");
  await page.locator(".shelf .tile > button:first-child").first().click();
  await q.fill("");
  await page.getByLabel("项目名称", { exact: true }).fill("界面展示");
  const collisions = [];
  const capture = async (id) => {
    if (process.env.LOCALE_SHOTS) {
      await page.waitForFunction(() => {
        const c = document.querySelector(".clip canvas");
        return c?.getContext("2d").getImageData(0, 0, 1, 1).data[3] > 0;
      });
      await page.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
      );
      await page.screenshot({
        path: process.env.LOCALE_SHOTS + "/" + id + ".png",
      });
    }
  };
  for (const language of ["简体中文", "English"]) {
    await button(language).click();
    for (const custom of [false, true]) {
      if (custom)
        await button(language === "English" ? "Custom" : "自定义").click();
      for (const width of [
        1600, 1450, 1440, 1351, 1281, 1191, 1081, 1024, 820, 581, 430, 390, 375,
        320,
      ]) {
        await page.setViewportSize({ width, height: 850 });
        const issue = await page.evaluate(() => {
          const [a, b, c] = [".left", ".center", ".right"].map((k) =>
            document.querySelector("header " + k).getBoundingClientRect(),
          );
          return (
            a.right > c.left ||
            c.right > innerWidth ||
            (b.top < c.bottom && (b.left < a.right || b.right > c.left)) ||
            document.documentElement.scrollWidth > innerWidth
          );
        });
        if ([1440, 390].includes(width) && !custom)
          await capture(language + "-" + width);
        if (issue) collisions.push([language, custom, width]);
      }
      await page.setViewportSize({ width: 1440, height: 900 });
      if (custom) await button("3:4").click();
    }
  }
  assert.deepEqual(collisions, []);
  assert.deepEqual(errors, []);
  console.log(
    "中英文切换、语言记忆、参数保留、跨语言搜索、转场与导出、14 种宽度的顶栏检查通过",
  );
} finally {
  await browser?.close();
  await server.close();
}
