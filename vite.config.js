import { readFileSync } from "node:fs";
import { defineConfig } from "vite";

// 公开试用版只发布本项目制作的界面示例与字体目录，保留本地版的原始对照素材。
export default defineConfig(({ mode }) => {
  const trial = mode === "trial";
  return {
    server: { watch: { usePolling: true, interval: 250 } },
    build: { copyPublicDir: !trial },
    plugins: trial
      ? [
          {
            name: "studio-trial",
            transformIndexHtml(html) {
              return html.replace("premotio · Local studio", "Motion Studio");
            },
            generateBundle() {
              const files = [
                "fonts.json",
                ...Array.from(
                  { length: 9 },
                  (_, i) => "showcase/" + (i + 1) + ".svg",
                ),
              ];
              for (const fileName of files) {
                this.emitFile({
                  type: "asset",
                  fileName,
                  source: readFileSync("public/" + fileName),
                });
              }
            },
          },
        ]
      : [],
  };
});
