// 目录随项目提供，只有明确选择在线字体时才请求对应的字形文件。
export const localFonts = [
  "Inter Variable",
  "Arial",
  "Georgia",
  "Helvetica Neue",
  "Times New Roman",
  "Courier New",
  "Impact",
  "Futura",
  "Avenir",
  "PingFang SC",
  "Songti SC",
];
export const catalog = fetch("/fonts.json")
  .then((r) => r.json())
  .catch(() => ({}));
const loads = new Map();
export async function loadFont({ font, weight }) {
  if (localFonts.includes(font))
    return document.fonts.load(weight + ' 28px "' + font + '"');
  const weights = (await catalog)[font];
  if (!weights) return;
  const nearest = weights.reduce((a, b) =>
    Math.abs(a - weight) <= Math.abs(b - weight) ? a : b,
  );
  const id = font + nearest;
  if (!loads.has(id)) {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href =
      "https://fonts.googleapis.com/css2?family=" +
      encodeURIComponent(font) +
      ":wght@" +
      nearest +
      "&display=swap";
    loads.set(
      id,
      new Promise((resolve, reject) => {
        link.onload = () =>
          resolve(document.fonts.load(nearest + ' 28px "' + font + '"'));
        link.onerror = () => reject(Error("Font unavailable: " + font));
      }),
    );
    document.head.appendChild(link);
  }
  await loads.get(id);
}
