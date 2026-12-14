# Personal motion assistant

[中文版](README.md)

This local MCP server exposes the studio’s 313 presets over stdio. The agent chooses shots and parameters. An isolated Chrome instance uses the studio’s renderer and encoder. No development server, online account or API key is required.

## Quick start

Install Chrome and Node.js 22.13 or newer. From the repository root, register once and start a fresh Codex session.

```sh
npm ci
npm ci --prefix mcp
codex mcp add motion_studio -- "$(command -v node)" "$PWD/mcp/server.mjs"
codex mcp get motion_studio
```

Other local clients can use the same executable and absolute script path. To move the checkout, run `codex mcp remove motion_studio` and register again. The default data directory is `~/Movies/动效助手`. Set `MOTION_HOME` before launch to select a private folder outside the repository.

Try “Use the first six demo screens for a 12-second product tour at 3:4 and 30 fps. Give me three four-second shots using Grid 02, Filmstrip 02 and Coverflow 01 with soft crossfades. Show me a contact sheet and a preview video.” Then ask to move a second from the last shot to the middle one. Once approved, request a 1080 short-edge MP4 and an editable project archive.

## Workflow

- Put images, videos and music in `素材`. Use `list_assets`, `find_motion` and `describe_preset` for discovery. Demo IDs run from `@demo/1.svg` to `@demo/9.svg`. Local filenames, paths and project text reach the agent. Asking it to view a frame may share that image with its provider.
- Use `create_project`, `list_projects`, `get_project`, `edit_project` and `restore_project`. Edits use the latest revision and one-based shot indices. Each revision keeps asset snapshots in `.工作区`. Use a different filename to replace an asset within a draft. Back up the entire data folder. Files are retained until manually removed.
- Six aspect ratios and 24, 25, 30 or 60 fps are supported. Each project allows 40 shots, 120 seconds and 80 assets totaling up to 256 MiB. Transitions occupy the beginning of the incoming shot. Position overlays in percentages and size them relative to a 1080-pixel short edge. Video sound is muted. A separate music track loops.
- `preview_project` generates a timestamped sheet with an optional 360 short-edge clip. `render_project` produces a 720 or 1080 short-edge MP4 and an optional project archive. `export_project` produces only the archive. Use `get_job` or `cancel_job`. Keep the client open during processing. Up to six jobs per connection run sequentially with a 20-minute render timeout per job. Resubmit interrupted jobs by revision.
- Find results in `输出`. Open the self-contained `.motion.zip` via Projects → Import project in the studio. Browser and server drafts are separate. Inspect framing and legibility before final delivery.

## Verification

With FFmpeg and ffprobe available, run `npm --prefix mcp test` from the repository root for isolated protocol, media and revision tests. Run `node mcp/test.mjs --demo` to check the registered command and produce an actual demo in the personal folder. [Read-only evaluation prompts](evaluation.xml) are provided in Chinese.
