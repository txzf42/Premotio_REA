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
