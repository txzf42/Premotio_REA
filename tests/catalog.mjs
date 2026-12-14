import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";

// 从排期的前四列独立核对顺序。已实现部分必须连续，不能跳号或重复。
const lines = (await readFile("复刻排期.csv", "utf8"))
  .trim()
  .split(/\r?\n/)
  .slice(1);
export const ids = lines
  .filter((line) => line.includes("已实现"))
  .map((line, i) => {
    const [rank, , , id] = line.split(",");
    assert.equal(+rank, i + 1);
    return id;
  });
export const count = ids.length;
export const familiesCount = new Set(ids.map((id) => id.slice(0, -3))).size;
assert.equal(new Set(ids).size, count);
assert.equal(lines.length, 313);
assert.equal(count, 313);
assert.equal(familiesCount, 44);

// 排期、对照数据和实际参数相互核对，避免只增加图库文字或出现重复编号。
const loadData = async (file) =>
  JSON.parse(await readFile("src/" + file + ".json", "utf8"));
const [variants, catalog, english] = await Promise.all(
  ["variants", "catalog", "preset-en"].map(loadData),
);
assert.deepEqual(Object.keys(catalog), ids);
for (const id of ids) {
  assert.ok(catalog[id][0] && english[id], id + " 缺少中英文名称");
}
for (const [batch, start, end] of [
  ["三", 101, 180],
  ["四", 181, 250],
  ["五", 251, 313],
]) {
  const data = (await readFile("第" + batch + "批对照.csv", "utf8"))
    .trim()
    .split(/\r?\n/)
    .slice(1);
  assert.equal(data.length, end - start + 1);
  data.forEach((line, j) => {
    const row = line.split(","),
      id = ids[start - 1 + j],
      v = variants[id];
    assert.equal(+row[0], start + j);
    assert.equal(row[1], id);
    assert.equal(row[2], catalog[id][0]);
    assert.ok(Math.abs(+row[3] - 60 * v.Duration) < 0.0001, id + " 循环帧数");
    assert.equal(+row[4], v.Duration);
    assert.equal(+row[5], v.Cycles);
    assert.equal(row[6], v.Ease);
    const frames = row[9].split(" ").map(Number);
    assert.equal(new Set(frames).size, 12);
    assert.ok(
      frames.every((f) => f >= 0 && f < +row[3]),
      id + " 采样帧号",
    );
    for (const k of [10, 11])
      assert.equal(row[k].split(" ").length, frames.length);
    for (const k of [12, 15, 16, 17, 18, 19])
      assert.ok(row[k] && +row[k] >= 0 && +row[k] <= 255, id + " 画幅记录");
  });
}
