# Local motion studio

[中文版](README.md)

On macOS, double-click `启动工作台.command`. Keep the terminal window open. Alternatively install with `npm ci`, run `npm run dev -- --host 127.0.0.1 --port 5180`, and build with `npm run build`. Use a modern Chromium browser with WebGL 2 and WebCodecs.

## Personal motion assistant

See the [macOS team installer](mcp/README.en.md#macos-team-installer) and [local MCP guide](mcp/README.en.md) to use all 313 presets, revise shots, preview frames, render videos and import self-contained archives back into the studio. The assistant runs locally and independently of the hosted trial.

## Language

Select **中** or **EN** in the top bar. On first use the studio follows your browser language, then remembers your choice locally. Switching preserves edits, custom names, media, text layers and motion values. Search works across languages, including “横向弧墙”, “Wall 01” and “Side arc”.

[Chinese interface](previews/studio-zh.png) · [English interface](previews/studio-en.png)

## Projects

Open **Projects** or choose **Open recent** in the project menu. Search by name, start a new project, or use **…** on a card to rename, duplicate or delete it. Each card shows when it was edited, its shot count and aspect ratio. [View the project panel in Chinese](previews/projects-zh.png)

- Each project gets the same 313 built-in presets grouped into 44 families. Saved presets and favorites are shared within this browser and site. Click **All** to clear filters and search.
- **UI picks** and the numbered batches are optional filters. Demo links load a timeline and create a separate project on the first edit.
- Projects keep their own shot settings, media order and aspect ratio. Copies reference the same files and can be edited independently. **Media** lists locally imported pictures and videos. Sample artwork appears in the shot. Switching projects resets undo history. Reloading restores the last opened saved project.

## Move or back up a project

[Open the hosted trial](https://y1uklmlbkuk8.meoo.fun/) · [Download the 12-shot example](previews/产品界面精选.motion.zip) · [Deployment notes in Chinese](秒悟发布评估.md)

1. Choose **Export → Export project with media**, **Project menu → Export project**, or the archive icon on a project card.
2. Keep the original `.motion.zip` file intact. In the destination browser, choose **Projects → Import project** or drag the file onto the canvas.
3. Each import creates a new project. Duplicate names get a number. Verify the timeline and assets before clearing the original browser. There is no automatic sync across sites or devices.

A package includes canvas settings, frame rate, shots, effects, transitions, text, and the original images, videos, backgrounds, logo and audio used by the project. Reused assets are stored once per reference ID. Favorites, the global preset library, unused files, undo history and font files stay behind. Online fonts need connectivity. System fonts depend on local installations. Large files depend on available memory and browser storage. Packages are unencrypted and include the original media, so review them before sharing.

## Repository contents

Source code, sample assets, tests, documentation and screenshots are tracked. Projects, imported media and language preferences stay in browser storage. Local video previews under `previews/` are excluded from the repository. Open the demo sequences in the running editor for live previews.

Run `npm test` with Chrome installed to check project switching, recovery, media reuse, both languages, persistence, search, responsive layouts and all 313 presets.

## 313 editable presets

[All 313 presets online](https://y1uklmlbkuk8.meoo.fun/?demo=all) · [12 product UI examples](https://y1uklmlbkuk8.meoo.fun/?demo=ui)

All five batches cover 44 families across all nine categories. See the [plan](复刻计划.md), [second batch comparison](第二批对照.csv) and [ranked list](复刻排期.csv).

**Reset one parameter.** Click the [purple dot](previews/reset-dot.png) beside a modified control to restore its initial value. Setting the original value manually also clears the dot. Undo restores the edit. Curve points and trim endpoints reset as groups. Resetting duration clears a trim that would leave no playable interval.

- [All 313 presets](http://127.0.0.1:5180/?demo=all) play in about 61 minutes and 11 seconds. The [local review of ranks 101–313](previews/review-101-313.mp4) shows one second of each preset, starting 32% into the loop.
- [Fifth batch, 251–313](http://127.0.0.1:5180/?demo=fifth) · [Measurements](第五批对照.csv). Paper distribution, collisions, wandering trails and light rays are approximate.
- [Fourth batch, 181–250](http://127.0.0.1:5180/?demo=fourth) · [Measurements](第四批对照.csv). Tour layouts and some Carousel 3D reverse faces still differ.
- [Third batch, 101–180](http://127.0.0.1:5180/?demo=third) · [Measurements](第三批对照.csv). Collage depth and randomized tile timing still differ.
- [Second batch, 51–100](http://127.0.0.1:5180/?demo=second) · [25-second overview](previews/second-50.mp4) · [Editor screenshot](previews/workspace-100.png). Select 51–100 in the library for this 623.7-second collection.
- [First 100 in sequence](http://127.0.0.1:5180/?demo=100) · [50-second overview](previews/library-100.mp4). The full timeline lasts 1,230.35 seconds. The overview shows ten presets per page for five seconds each at 60 fps.
- [12 product UI picks](http://127.0.0.1:5180/?demo=ui) · [48-second preview](previews/ui-12.mp4). The 139.75-second editable sequence uses nine original activity screens. Bento, Wipe and Filmstrip use fitted framing to keep titles and navigation visible.
- [First 50 in sequence](http://127.0.0.1:5180/?demo=50) · [25-second overview](previews/library-50.mp4). The full timeline lasts 606.65 seconds. The overview shows ten presets per page for five seconds each. Both videos are local 60 fps renders.
- Toggle UI picks in the library, browse a family or search by preset ID, Chinese name or use case. Each numbered preset can be applied, favorited and reset individually.

[Editor](http://127.0.0.1:5180/) · [Original ten in sequence](http://127.0.0.1:5180/?demo) · [40-second local render](previews/ten-presets.mp4)

[Square Roll editor](http://127.0.0.1:5180/?demo=roll) · [16-second Roll loop at 960×960 and 60 fps](previews/roll-square.mp4)

Open a family, hover the preview, and apply its numbered preset. Drop pictures or video clips onto the stage. Reorder media in the inspector, type values by clicking slider numbers, edit the grid camera path, and adjust timing, easing and distortion. Click the stage or press Space to play. Use the arrow keys for frame stepping. Add a shot and select a preset, drag shots to reorder, double-click to trim, and select a join to change transitions. Drag text and logos directly on the stage. The sound panel supports a looping soundtrack with offset and gain. Imported clips supply visuals only.

The original demo combines Grid 08 and the first presets from Marquee, Trail, Tunnel, Roll, Film, Filmstrip, Ring, Carousel and Deck. Their default lengths total 139.8 seconds. The 720×960, 60 fps preview uses the first four seconds of each shot. Encoding to MP4 or WebM happens locally. High resolutions depend on browser codec support and available memory.

Projects and media live in IndexedDB for this browser and origin. Switching ports or clearing site data affects access. Deleting a project does not purge imported files. Cloud accounts, sync, payments, and remote agent integrations are outside this build.

Independent approximation based on visible controls and frames from the [site](https://premotio.com/) and [public editor](https://app.premotio.com/). Timing, shaders, transitions and secondary options differ. The nine sample posters are for local comparison. Redistribution rights were not verified. Replace samples and branding before publication. The [Fontsource directory](https://api.fontsource.org/v1/fonts) is local. Selecting an online font fetches CSS and fonts from Google Fonts.

See `src/catalog.json` for ordering and labels, `src/variants.json` for individual settings, `src/motions.js`, `src/layouts.js`, `src/spatial.js`, `src/scenes.js`, `src/trails.js` and `src/gravity.js` for motion families, `src/ranges.json` for observed values, `src/model.js` for preset definitions, `src/renderer.js` for motion and compositing and `src/export.js` for encoding.

## Motion comparison

The table below describes the original ten only. The 40 additions were sampled at 323 reference positions. Collision paths, parallax placement, stack movement and 3D projections remain approximate.

The reference timeline and local renderer were matched by frame number for 363 pairs of 484×645 images in a 1440×900 browser window. Average absolute error per color channel fell from 9.89 to 1.83 on a 0–255 scale. This measures sampled visual differences only. The [Chinese comparison table](README.md#动效对照记录) lists results per preset.

| Preset | Frames | Before | After | Focus |
|---|---:|---:|---:|---|
| Grid | 34 | 22.57 | 2.47 | Media order and speed-dependent distortion |
| Marquee | 34 | 2.91 | 2.09 | Lane and card dimensions |
| Trail | 46 | 3.94 | 2.64 | Entry, scale and tail fade |
| Tunnel | 34 | 43.52 | 3.80 | Wall orientation, order, projection and depth fading |
| Roll | 37 | 3.54 | 1.30 | Tangent clipping and responsive flat area |
| Film | 37 | 6.94 | 1.58 | Camera elevation, cylinder visibility and reflections |
| Filmstrip | 37 | 4.97 | 1.32 | Proportional resizing and row centering |
| Ring | 32 | 0.68 | 0.68 | Camera-space depth ordering |
| Carousel | 34 | 0.86 | 0.89 | Vertical focus and tilt axis, slight increase in default image error |
| Deck | 38 | 11.59 | 1.37 | Easing, flip timing, spacing and scale |

Vertical Roll was checked over 960 frames at each of six aspect ratios. Initial content bounds differed by at most one pixel from the reference. Manual offsets and forced card ratios can still crop media. Saved projects retain their curves. Reapply Deck to use the new default easing.

With Chrome installed, run `node tests/motion.mjs` to check all 313 loops, preset selection, individual reset and undo, six aspect ratios including 72 extra samples for each preset after the first 50, the UI shortlist, Chinese search and 3,840 frames of marked gradient cards across both scroll axes and six aspect ratios. The test runs locally on a separate port.


## Second batch comparison

Each of the 50 additions was compared with the [reference editor](https://app.premotio.com/) using 12 time samples at 3:4 and the first frame at five other ratios. The 850 comparisons use browser previews only. The loop durations and easing names agree. Wall 04 scatter, Wall 08 edge dispersion and Magazine page overlap still differ. The [comparison table](第二批对照.csv) reports mean absolute channel differences on a 0–255 scale for equal-size frames, including the background.
