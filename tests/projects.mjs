import { count, familiesCount } from "./catalog.mjs";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createServer } from "vite";

// 用独立浏览器覆盖演示、命名冲突、项目切换和本地存档的完整流程。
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
    locale: "en-US",
    viewport: { width: 1440, height: 900 },
  });
  page.setDefaultTimeout(7000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const button = (name) =>
    page.getByRole("button", { name, exact: true }).first();
  const click = (name) => button(name).click();
  const title = page.getByLabel("Project name", { exact: true });
  const saved = () => page.locator('.local[title="Saved"]').waitFor();
  const cards = page.locator(".project");
  const covers = () => page.locator(".shelf .tile strong").allTextContents();
  const apply = async (id) => {
    await page.getByPlaceholder("Search presets").fill(id);
    await page.locator(".shelf .tile > button:first-child").first().click();
    await saved();
    assert.match(await page.locator(".inspector").innerText(), new RegExp(id));
  };
  await page.goto(url + "?demo=ui");
  await click("Pause");
  const families = await covers();
  assert.equal(families.length, familiesCount);
  async function checkLibrary(shots) {
    assert.equal(
      await page.locator(".library .title small").innerText(),
      String(count),
    );
    assert.deepEqual(await covers(), families);
    assert.equal(await page.locator(".track .slot").count(), shots);
  }
  await checkLibrary(12);
  await click("Media");
  assert.equal(await page.locator(".library .title small").innerText(), "0");
  await click("Projects");
  assert.equal(await cards.count(), 0);
  await click("New project");
  await title.fill("UI showcase");
  await click("1:1");
  await saved();
  await checkLibrary(1);
  await apply("Stack 04");
  await click("Project menu");
  await click("Play presets 51–100");
  await click("Pause");
  await checkLibrary(50);
  await click("Projects");
  assert.equal(await cards.count(), 1);
  await page.getByTitle("UI showcase", { exact: true }).click();
  await checkLibrary(1);
  assert.equal(await title.inputValue(), "UI showcase");
  assert.equal(await button("1:1").getAttribute("aria-pressed"), "true");
  await click("Projects");
  await click("Manage project · UI showcase");
  await click("Duplicate");
  await saved();
  assert.equal(await title.inputValue(), "UI showcase copy");
  await title.fill("Presets 51–100");
  await click("16:9");
  await apply("Roll 01");
  await click("Project menu");
  await click("Open recent");
  assert.equal(await cards.count(), 2);
  assert.equal(
    await page.locator(".project[aria-current=true] strong").innerText(),
    "Presets 51–100",
  );
  const query = page.getByPlaceholder("Search projects");
  await query.fill("showcase");
  assert.equal(await cards.count(), 1);
  await click("Manage project · UI showcase");
  await page.locator(".projectEdit input").fill("Version A");
  await click("Rename");
  await query.fill("");
  await page.getByTitle("Version A", { exact: true }).waitFor();
  assert.equal(await title.inputValue(), "Presets 51–100");
  if (process.env.PROJECT_SCREENSHOT) {
    await click("简体中文");
    await page
      .locator(".project[aria-current=true] button[aria-expanded]")
      .click();
    await page.screenshot({ path: process.env.PROJECT_SCREENSHOT });
    await click("English");
  }
  await page.getByTitle("Version A", { exact: true }).click();
  await page.reload();
  await saved();
  assert.equal(await title.inputValue(), "Version A");
  assert.equal(await button("1:1").getAttribute("aria-pressed"), "true");
  assert.match(await page.locator(".inspector").innerText(), /Stack 04/);
  assert.ok(await button("Undo").isDisabled());
  await click("Projects");
  await click("Manage project · Version A");
  page.once("dialog", (dialog) => dialog.accept());
  await click("Delete project");
  await page.locator(".shelf").waitFor();
  await checkLibrary(1);
  assert.equal(await title.inputValue(), "Presets 51–100");
  assert.equal(await button("16:9").getAttribute("aria-pressed"), "true");
  assert.match(await page.locator(".inspector").innerText(), /Roll 01/);
  await click("Project menu");
  page.once("dialog", (dialog) => dialog.accept());
  await click("Delete project");
  await page.locator('.local[title="Not saved"]').waitFor();
  await page.reload();
  await click("Projects");
  assert.equal(await cards.count(), 0);
  // 导入的素材与自存预设跨项目可用，各镜头的素材选择独立保存。
  await click("New project");
  await saved();
  await click("Media");
  const picker = page.waitForEvent("filechooser");
  await click("Upload media");
  await (await picker).setFiles("public/showcase/1.svg");
  const library = page.locator(".library .media").first();
  const shot = page.locator(".library .media").last();
  await library.locator("img").waitFor();
  await saved();
  assert.equal(await shot.locator("img").count(), 1);
  page.once("dialog", (dialog) => dialog.accept("My preset"));
  await click("Save preset");
  await click("Projects");
  await click("New project");
  await saved();
  await page.reload();
  await saved();
  assert.equal(
    await page.locator(".library .title small").innerText(),
    String(count + 1),
  );
  await page.getByText("My preset", { exact: true }).click();
  await saved();
  await click("Media");
  assert.equal(await library.locator("img").count(), 1);
  assert.equal(await shot.locator("img").count(), 9);
  await library.locator("img").click();
  await saved();
  assert.equal(await shot.locator("img").count(), 10);
  await click("Projects");
  await page.locator(".project:not([aria-current]) button").first().click();
  await click("Media");
  assert.equal(await shot.locator("img").count(), 1);
  assert.deepEqual(errors, []);
  console.log(
    "项目与预设分离、演示只读浏览、项目搜索、复制、独立编辑、重命名、刷新和删除检查通过",
  );
} finally {
  await browser?.close();
  await server.close();
}
