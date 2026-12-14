import { LocaleProvider, LanguageSwitch, useLocale } from "./locale";
import React, { useState, useRef, useEffect, useLayoutEffect } from "react";
import { createRoot } from "react-dom/client";
import { set, entries, del } from "idb-keyval";
import {
  ChevronDown,
  Undo2,
  Redo2,
  Command,
  Moon,
  Sun,
  Download,
  FileArchive,
  FolderInput,
  Play,
  Pause,
  SkipBack,
  ChevronLeft,
  ChevronRight,
  Scissors,
  Copy,
  Plus,
  X,
  Settings2,
  PanelsTopLeft,
} from "lucide-react";
import "@fontsource-variable/inter";
import "./style.css";
import {
  blank,
  names as ranked,
  batches,
  label,
  preset,
  initialPreset,
  ratios,
  total,
  locate,
  duration,
  clamp,
  samples,
  screens,
} from "./model";
import { draw, prepare, urls, url, asset, seekVideos } from "./renderer";
import { Icon, Seg, Row, Slider, Inspector } from "./controls";
import { Library, Preview } from "./library";
const clock = (t) =>
  Math.floor(t / 60) + ":" + (t % 60).toFixed(2).padStart(5, "0");
const db = await entries();
for (const [key, v] of db)
  if (v instanceof Blob) urls.set(key, URL.createObjectURL(v));
const projects = db
  .filter(([k]) => k.startsWith("project:"))
  .map((a) => a[1])
  .sort((a, b) => b.modified - a.modified);
// 演示只在编辑之后写入本地项目，不替换用户原有的作品。
function demo(selection) {
  const batch = batches.find((b) => b.key === selection);
  if (
    batch ||
    ["50", "ui", "100", String(ranked.length), "all"].includes(selection)
  ) {
    if (selection === "all") selection = String(ranked.length);
    const ids = batch
      ? batch.ids
      : ranked.slice(0, selection === "ui" ? 12 : Number(selection));
    return {
      ...blank(),
      title:
        selection === "ui"
          ? "UI showcase"
          : batch
            ? "Presets " + batch.title
            : selection + " presets",
      shots: ids.map((id) =>
        preset(id, selection === "ui" ? screens : samples),
      ),
    };
  }
  if (selection === "roll") {
    return {
      ...blank(),
      title: "Roll 01 · 1:1",
      ratio: "1:1",
      w: 1,
      h: 1,
      shots: [preset("Roll")],
    };
  }
  const names = [
    "Grid",
    "Marquee",
    "Trail",
    "Tunnel",
    "Roll",
    "Film",
    "Filmstrip",
    "Ring",
    "Carousel",
    "Deck",
  ];
  return { ...blank(), title: "Ten loops", shots: names.map((n) => preset(n)) };
}
const selectedDemo = new URLSearchParams(location.search).get("demo");
const showcase = selectedDemo !== null;
const init = showcase
  ? demo(selectedDemo)
  : projects.find((p) => p.id === localStorage.active) ||
    projects[0] ||
    blank();
function App() {
  const { t, cn, presetLabel, projectName } = useLocale();
  const [doc, write] = useState(init),
    [saved, save] = useState(projects),
    [custom, store] = useState(db.find((a) => a[0] === "presets")?.[1] || []);
  const [tab, setTab] = useState("Library"),
    [dark, theme] = useState(localStorage.theme === "dark"),
    [open, sidebar] = useState(""),
    [join, setJoin] = useState(false),
    [modal, show] = useState(""),
    [menu, toggle] = useState(false),
    [adding, add] = useState(false),
    [msg, toast] = useState(""),
    [steps, mark] = useState([]),
    [page, tour] = useState(0);
  useEffect(() => {
    if (!showcase) return;
    window.history.replaceState(null, "", location.pathname);
    let mounted = true;
    prepare(init).then(() => {
      if (mounted && !session.current) play(true);
    });
    return () => {
      mounted = false;
    };
  }, []);
  const [res, resolution] = useState(720),
    [fmt, format] = useState("MP4"),
    [busy, progress] = useState(null),
    [size, resize] = useState([640, 480]),
    [isCustom, customize] = useState(!ratios.includes(doc.ratio));
  const [idx, index] = useState(0),
    [playing, play] = useState(false),
    [status, statusSet] = useState(
      projects.length && !showcase ? "Saved" : "Not saved",
    );
  const s = doc.shots[idx] || doc.shots[0],
    len = total(doc.shots),
    start = (i) => total(doc.shots.slice(0, i)),
    current = start(idx);
  const seeking = useRef(0),
    canvas = useRef(),
    stage = useRef(),
    bar = useRef(),
    time = useRef(0),
    playback = useRef(null),
    timer = useRef(),
    cursor = useRef(),
    past = useRef([]),
    future = useRef([]),
    stamp = useRef(0),
    cancel = useRef(),
    sound = useRef(),
    file = useRef(),
    input = useRef(),
    archiveInput = useRef(),
    move = useRef(),
    notifyId = useRef(),
    updated = useRef(false),
    dragText = useRef(),
    dragShot = useRef(),
    counter = useRef();
  const notify = (t) => {
    toast(t);
    clearTimeout(notifyId.current);
    notifyId.current = setTimeout(() => toast(""), 3200);
  };
  const done = (k) => mark((v) => (v.includes(k) ? v : [...v, k]));
  function update(change, force = false) {
    if (
      force ||
      performance.now() - stamp.current > 300 ||
      !past.current.length ||
      future.current.length
    ) {
      past.current.push(doc);
      if (past.current.length > 90) past.current.shift();
    }
    stamp.current = performance.now();
    future.current = [];
    updated.current = true;
    statusSet("Saving…");
    write({ ...doc, ...change, modified: Date.now() });
  }
  function patch(change, edited = true, force = false) {
    update(
      {
        shots: doc.shots.map((a, i) =>
          i === idx ? { ...a, ...change, edited: edited || a.edited } : a,
        ),
      },
      force,
    );
    if (edited) done(2);
  }
  function history(back) {
    const arr = back ? past : future,
      other = back ? future : past;
    if (!arr.current.length) return;
    const value = arr.current.pop();
    other.current.push(doc);
    updated.current = true;
    write(value);
    const i = Math.min(value.shots.length - 1, idx);
    index(i);
    setJoin(false);
    play(false);
    time.current = total(value.shots.slice(0, i));
    customize(!ratios.includes(value.ratio));
    stamp.current = 0;
  }
  // 浏览、创建和编辑分别处理。打开旧项目不会改动更新时间，演示首次编辑后才写入。
  const session = useRef(0);
  function openProject(p, create = false, imported = false) {
    toggle(false);
    setTab("Library");
    sidebar("");
    if (p.id === doc.id) return;
    session.current++;
    seeking.current++;
    playback.current = null;
    time.current = 0;
    past.current = [];
    future.current = [];
    stamp.current = 0;
    index(0);
    setJoin(false);
    add(false);
    play(false);
    customize(!ratios.includes(p.ratio));
    updated.current = create;
    const existing = imported || saved.some((a) => a.id === p.id);
    if (existing) localStorage.active = p.id;
    statusSet(create ? "Saving…" : existing ? "Saved" : "Not saved");
    write(p);
  }
  function newProject() {
    const p = blank();
    const title = uniqueTitle(projectName(p));
    if (title !== projectName(p)) Object.assign(p, { title, autoTitle: false });
    openProject(p, true);
  }
  function uniqueTitle(base) {
    const used = new Set(saved.map(projectName));
    let title = base;
    for (let suffix = 2; used.has(title); suffix++) title = base + " " + suffix;
    return title;
  }
  function copyProject(p) {
    openProject(
      {
        ...structuredClone(p),
        id: crypto.randomUUID(),
        autoTitle: false,
        title: uniqueTitle(projectName(p) + (cn ? " 副本" : " copy")),
      },
      true,
    );
  }
  function remember(p) {
    save((old) => [p, ...old.filter((a) => a.id !== p.id)]);
  }
  async function renameProject(p, title) {
    if (!title || title === projectName(p)) return;
    const change = { title, autoTitle: false };
    if (doc.id === p.id) {
      update(change, true);
      return;
    }
    const renamed = { ...p, ...change, modified: Date.now() };
    try {
      await set("project:" + p.id, renamed);
      remember(renamed);
    } catch {
      notify("Save failed");
    }
  }
  async function removeProject(p) {
    if (
      !confirm(
        cn
          ? "删除项目「" + projectName(p) + "」？"
          : "Delete " + projectName(p) + "?",
      )
    )
      return;
    toggle(false);
    try {
      await del("project:" + p.id);
      const remaining = saved.filter((a) => a.id !== p.id);
      save(remaining);
      if (localStorage.active === p.id) localStorage.removeItem("active");
      if (doc.id === p.id) openProject(remaining[0] || blank());
    } catch {
      notify("Could not delete project");
    }
  }
  useEffect(() => {
    if (!updated.current) return;
    updated.current = false;
    const p = { ...doc, modified: Date.now() };
    let active = true;
    statusSet("Saving…");
    // 切换项目后完成的旧写入仍更新项目列表，但不覆盖当前项目的保存提示和恢复位置。
    set("project:" + p.id, p)
      .then(() => {
        remember(p);
        if (active) {
          localStorage.active = p.id;
          statusSet("Saved");
        }
      })
      .catch(() => {
        if (active) statusSet("Save failed");
        else notify("Save failed");
      });
    return () => {
      active = false;
    };
  }, [doc]);
  function apply(p) {
    const next = {
      ...p,
      media: s.media.length ? s.media : samples,
      join: s.join,
      seconds: s.seconds,
    };
    const shots = doc.shots.slice();
    if (adding) {
      shots.splice(idx + 1, 0, { ...next, join: "Cut" });
      index(idx + 1);
      time.current = start(idx + 1);
    } else {
      shots[idx] = next;
      time.current = current;
    }
    update({ shots }, true);
    add(false);
    setJoin(false);
    play(false);
    done(0);
  }
  function duplicate() {
    const shots = doc.shots.slice();
    shots.splice(idx + 1, 0, { ...s, join: "Cut" });
    update({ shots }, true);
    index(idx + 1);
    time.current = start(idx + 1);
    play(false);
    setJoin(false);
  }
  function removeShot(i) {
    if (doc.shots.length < 2) return;
    const shots = doc.shots.filter((_, j) => i !== j);
    update({ shots }, true);
    index(0);
    seek(0);
    setJoin(false);
  }
  function paint(t) {
    if (!canvas.current || busy != null) return;
    t = clamp(t, 0, len);
    draw(canvas.current, doc, t, playing);
    timer.current.textContent = clock(t);
    counter.current.title = cn
      ? "第 " +
        Math.round(t * doc.fps) +
        " 帧，共 " +
        Math.round(len * doc.fps) +
        " 帧"
      : "Frame " + Math.round(t * doc.fps) + " of " + Math.round(len * doc.fps);
    cursor.current.style.left = (100 * t) / len + "%";
    const box = bar.current.parentElement;
    const left = (t / len) * trackWidth;
    if (left < box.scrollLeft || left > box.scrollLeft + box.clientWidth - 3)
      box.scrollLeft = Math.max(0, left - box.clientWidth * 0.18);
  }
  function syncVideo(t) {
    const [at] = locate(doc.shots, t);
    if (!doc.shots[at].media.some((id) => id.startsWith("video:"))) return;
    const token = ++seeking.current;
    seekVideos(doc, t).then(() => {
      if (token === seeking.current && Math.abs(t - time.current) < 0.0001)
        paint(t);
    });
  }
  function seek(t, stop = true) {
    playback.current = null;
    if (stop) play(false);
    time.current = clamp(t, 0, len);
    const [i] = locate(doc.shots, time.current);
    index(i);
    if (!join || i !== idx) setJoin(false);
    paint(time.current);
    if (stop) syncVideo(time.current);
  }
  function togglePlay() {
    if (time.current >= len) time.current = 0;
    play(!playing);
  }
  useLayoutEffect(() => {
    const ro = new ResizeObserver(([e]) => {
      const { width: w, height: h } = e.contentRect;
      resize([w, h]);
    });
    ro.observe(stage.current);
    return () => ro.disconnect();
  }, []);
  let width = Math.max(1, Math.min(size[0], (size[1] * doc.w) / doc.h)),
    height = (width * doc.h) / doc.w,
    dpr = Math.min(2, window.devicePixelRatio);
  useLayoutEffect(() => {
    if (!playing || busy != null) playback.current = null;
    if (busy != null) return;
    let live = true,
      id,
      frame = -1;
    // 以显示时间为基准取最近一帧，跨镜头和调整参数时沿用同一起点。
    const now = document.timeline.currentTime ?? performance.now();
    const fps = doc.fps,
      count = Math.ceil(len * fps - 1e-6);
    if (
      playing &&
      (!playback.current ||
        playback.current.fps !== fps ||
        playback.current.count !== count)
    ) {
      playback.current = {
        at: now,
        first: Math.round(time.current * fps),
        fps,
        count,
      };
    }
    const run = (now) => {
      const clock = playback.current;
      const f =
        playing && clock
          ? (clock.first +
              Math.round((Math.max(0, now - clock.at) * fps) / 1000)) %
            count
          : Math.round(time.current * fps);
      const t = playing ? f / fps : clamp(time.current, 0, len);
      time.current = t;
      if (f !== frame) {
        paint(t);
        frame = f;
      }
      if (playing) {
        const [i] = locate(doc.shots, t);
        if (i !== idx) {
          index(i);
          setJoin(false);
        }
        if (sound.current?.duration) {
          const wanted = (t + (doc.offset || 0)) % sound.current.duration;
          if (Math.abs(sound.current.currentTime - wanted) > 0.09)
            sound.current.currentTime = wanted;
        }
        id = requestAnimationFrame(run);
      }
    };
    run(now);
    prepare(doc)
      .then(() => {
        if (live && !playing) {
          paint(time.current);
          syncVideo(time.current);
        }
      })
      .catch(() => notify("Check media or online font availability"));
    for (const [k] of urls)
      if (k.startsWith("video:") && (!playing || !s.media.includes(k)))
        asset(k).el.pause();
    return () => {
      live = false;
      cancelAnimationFrame(id);
    };
  }, [doc, playing, width, height, busy, idx, cn]);
  useEffect(() => {
    const a = sound.current;
    if (!a) return;
    a.volume = doc.volume;
    if (playing) a.play().catch(() => notify("Cannot play audio"));
    else a.pause();
  }, [playing, doc.sound, doc.volume]);
  useEffect(() => {
    const key = (e) => {
      if (e.key === "Escape" && busy === null) {
        show("");
        toggle(false);
        sidebar("");
        setJoin(false);
        add(false);
      }
      if (
        /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) ||
        modal ||
        busy != null
      )
        return;
      const meta = e.ctrlKey || e.metaKey;
      if (e.code === "Space") {
        e.preventDefault();
        togglePlay();
      }
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        seek(time.current + (e.key === "ArrowLeft" ? -1 : 1) / doc.fps);
      }
      if (e.key === "Home") seek(0);
      if (meta && e.key.toLowerCase() === "z") {
        e.preventDefault();
        history(!e.shiftKey);
      }
      if (meta && e.key.toLowerCase() === "d") {
        e.preventDefault();
        duplicate();
      }
      if (e.key === "Delete" || e.key === "Backspace") removeShot(idx);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  function upload(kind, i) {
    file.current = { kind, i, session: session.current };
    input.current.accept =
      kind === "sound"
        ? "audio/*"
        : ["logo", "bg"].includes(kind)
          ? "image/*"
          : "image/*,video/*";
    input.current.multiple = ["media", "replace"].includes(kind) && i == null;
    input.current.value = "";
    input.current.click();
  }
  async function load(files, kind, i, origin = session.current) {
    try {
      const ids = [];
      for (const f of files) {
        if (!/^(audio|image|video)\//.test(f.type)) continue;
        const id =
          f.type.split("/")[0] + ":" + crypto.randomUUID() + ":" + f.name;
        urls.set(id, URL.createObjectURL(f));
        await set(id, f);
        ids.push(id);
      }
      if (!ids.length || origin !== session.current) return;
      const id = ids[0];
      if (kind === "sound") {
        let a = new Audio(url(id));
        await new Promise((r, j) => {
          a.onloadedmetadata = r;
          a.onerror = j;
        });
        if (origin !== session.current) return;
        update({ sound: id, offset: 0, soundLen: a.duration });
      } else if (kind === "logo")
        update({ logo: { id, size: 160, x: 50, y: 50, opacity: 1 } });
      else if (kind === "bg") patch({ bg: id });
      else {
        let media =
          kind === "replace" ||
          s.media.every((id) => samples.includes(id) || screens.includes(id))
            ? ids
            : [...s.media, ...ids];
        if (i != null) {
          media = s.media.slice();
          media[i] = id;
        }
        patch({ media });
        done(1);
      }
      show("");
    } catch {
      notify("Could not import media");
    }
  }
  const changeText = (i, o) =>
    update({ texts: doc.texts.map((l, j) => (i === j ? { ...l, ...o } : l)) });
  const setRatio = (w, h, custom) => {
    customize(custom);
    update({ w, h, ratio: w + ":" + h }, true);
  };
  function savePreset() {
    const title = prompt(
      t("Preset name"),
      presetLabel(label(s)) + " · " + (custom.length + 1),
    );
    if (!title) return;
    const {
      media,
      initial: previous,
      title: oldTitle,
      edited,
      join,
      seconds,
      ...initial
    } = s;
    const next = [
      { ...s, title, initial, edited: false },
      ...custom.filter((a) => a.title !== title),
    ];
    store(next);
    set("presets", next);
    notify("Preset saved");
  }
  function importProject() {
    toggle(false);
    archiveInput.current.value = "";
    archiveInput.current.click();
  }
  async function transferPackage(file, source = doc) {
    if (busy != null) return;
    toggle(false);
    play(false);
    progress(0);
    show(file ? "Import project" : "Export project");
    try {
      const { downloadPackage, readPackage, storePackage } =
        await import("./archive");
      if (file) {
        const pack = await readPackage(file, progress);
        const title = uniqueTitle(
          pack.project.title.trim() || t("Untitled loop"),
        );
        const restored = await storePackage(pack, title);
        remember(restored);
        openProject(restored, false, true);
        notify("Project imported");
      } else {
        await downloadPackage(
          { ...source, title: projectName(source), autoTitle: false },
          progress,
        );
        notify("Project package downloaded");
      }
    } catch (error) {
      if (error.name === "QuotaExceededError")
        notify("Not enough browser storage");
      else if (
        [
          "Missing media. Check this project before exporting.",
          "Unsupported project version",
          "Project data is too large",
        ].includes(error.message)
      )
        notify(error.message);
      else
        notify(
          file
            ? "Could not import. Choose an intact .motion.zip package."
            : "Could not export project",
        );
    } finally {
      progress(null);
      show("");
    }
  }
  const exportProject = (source) => transferPackage(null, source);
  async function exportVideo() {
    cancel.current = false;
    progress(0);
    play(false);
    try {
      const { encode } = await import("./export");
      await encode(
        { ...doc, title: projectName(doc) },
        res,
        fmt,
        progress,
        cancel,
      );
      if (!cancel.current) {
        done(3);
        show("");
        notify("Export complete");
      }
    } catch (e) {
      notify(e.message);
      console.error(e);
    } finally {
      progress(null);
    }
  }
  const trim = () => {
      play(false);
      show("Trim");
    },
    close = () => sidebar("");
  // 镜头多时给时间尺留出横向空间，仍按实际时长分配每段宽度。
  const trackWidth = Math.max(
    size[0] + 16,
    Math.min(20000, doc.shots.length * 156),
  );
  const ticks =
    [0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600].find(
      (t) => len / t <= Math.max(3, trackWidth / 55),
    ) || Math.ceil(len / 10);
  function scrub(e) {
    const b = bar.current.getBoundingClientRect();
    seek(len * clamp((e.clientX - b.left) / b.width));
    setJoin(false);
  }
  const tourStart = () => {
    tour(0);
    show("Tour");
  };
  return (
    <main
      className={dark ? "dark" : ""}
      onPointerDown={(e) => {
        if (!e.target.closest(".menu")) toggle(false);
      }}
    >
      <input
        hidden
        ref={input}
        type="file"
        onChange={(e) =>
          load(
            [...e.target.files],
            file.current.kind,
            file.current.i,
            file.current.session,
          )
        }
      />
      <input
        hidden
        type="file"
        ref={archiveInput}
        accept=".zip,application/zip"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) transferPackage(file);
        }}
      />
      {doc.sound && <audio ref={sound} loop src={url(doc.sound)} />}
      <header>
        <div className="left">
          <button
            className="brand"
            onClick={() => {
              setTab("Projects");
              sidebar("left");
            }}
          >
            <div className="logo">
              {[0, 1].map((i) => (
                <span key={i}>✺</span>
              ))}
            </div>
            {import.meta.env.MODE === "trial"
              ? cn
                ? "动效工作台"
                : "Motion Studio"
              : "premotio"}
          </button>
          <div className="divider" />
          <div className="menu">
            <Icon
              title="Project menu"
              as={ChevronDown}
              onClick={() => toggle(!menu)}
            />
            {menu && (
              <div className="popup">
                <button onClick={newProject}>{t("New project")}</button>
                <button
                  onClick={() => {
                    setTab("Projects");
                    sidebar("left");
                    toggle(false);
                  }}
                >
                  {t("Open recent")}
                </button>
                <button onClick={importProject}>
                  {t("Import project")}
                  <FolderInput />
                </button>
                <button onClick={() => exportProject(doc)}>
                  {t("Export project")}
                  <FileArchive />
                </button>
                <button onClick={() => copyProject(doc)}>
                  {t("Duplicate project")}
                </button>
                {saved.some((a) => a.id === doc.id) && (
                  <button onClick={() => removeProject(doc)}>
                    {t("Delete project")}
                  </button>
                )}
                <hr />
                <button
                  onClick={() => {
                    openProject(demo());
                    play(true);
                  }}
                >
                  {t("Play original 10")}
                </button>
                <button
                  onClick={() => {
                    openProject(demo("ui"));
                    play(true);
                  }}
                >
                  {t("Play UI picks")}
                </button>
                <button
                  onClick={() => {
                    openProject(demo("50"));
                    play(true);
                  }}
                >
                  {t("Play first 50 presets")}
                </button>
                {batches.map(({ key, title }) => (
                  <button
                    key={key}
                    onClick={() => {
                      openProject(demo(key));
                      play(true);
                    }}
                  >
                    {cn ? "播放第 " + title + " 套" : "Play presets " + title}
                  </button>
                ))}
                {[100, ranked.length].map((count) => (
                  <button
                    key={count}
                    onClick={() => {
                      openProject(demo(String(count)));
                      play(true);
                    }}
                  >
                    {cn
                      ? "播放前 " + count + " 套"
                      : "Play first " + count + " presets"}
                  </button>
                ))}
                <button onClick={tourStart}>{t("Getting started")}</button>
              </div>
            )}
          </div>
          <input
            aria-label={t("Project name")}
            value={projectName(doc)}
            onChange={(e) =>
              update({ title: e.target.value, autoTitle: false })
            }
          />
          <small className="saved">{t(status)}</small>
        </div>
        <div className="center">
          <Seg
            items={[...ratios, "Custom"]}
            value={isCustom ? "Custom" : doc.ratio}
            onChange={(v) =>
              v === "Custom"
                ? customize(true)
                : setRatio(...v.split(":").map(Number), false)
            }
          />
          {isCustom && (
            <div className="custom">
              {["w", "h"].map((k) => (
                <label key={k}>
                  {cn ? (k === "w" ? "宽" : "高") : k.toUpperCase()}
                  <input
                    aria-label={t(k === "w" ? "Width" : "Height")}
                    type="number"
                    min={1}
                    max={8192}
                    defaultValue={doc[k]}
                    key={k}
                    onBlur={(e) => (e.target.value = doc[k])}
                    onChange={(e) => {
                      if (!e.target.value) return;
                      let v = clamp(+e.target.value, 1, 8192);
                      const other = doc[k === "w" ? "h" : "w"];
                      if (Math.max(other / v, v / other) > 32) return;
                      setRatio(
                        k === "w" ? v : doc.w,
                        k === "h" ? v : doc.h,
                        true,
                      );
                    }}
                  />
                </label>
              ))}
            </div>
          )}
          <Seg
            items={[24, 25, 30, 60]}
            value={doc.fps}
            onChange={(fps) => update({ fps })}
          />
          <small>{t("FPS")}</small>
        </div>
        <div className="right">
          <Icon
            title="Undo"
            as={Undo2}
            disabled={!past.current.length}
            onClick={() => history(true)}
          />
          <Icon
            title="Redo"
            as={Redo2}
            disabled={!future.current.length}
            onClick={() => history(false)}
          />
          <Icon
            title="Keyboard shortcuts"
            as={Command}
            onClick={() => show("Keyboard shortcuts")}
          />
          <div className="divider" />
          <Icon
            title="Theme"
            as={dark ? Sun : Moon}
            onClick={() => {
              theme(!dark);
              localStorage.theme = dark ? "light" : "dark";
            }}
          />
          <LanguageSwitch />
          <Icon
            title="Export"
            className="primary"
            as={Download}
            onClick={() => {
              play(false);
              show("Export");
            }}
          >
            {t("Export")}
          </Icon>
          <button
            className="line local"
            title={t(status)}
            onClick={() => {
              setTab("Projects");
              sidebar("left");
            }}
          >
            {t("Local")}
          </button>
        </div>
      </header>
      <aside className={"library " + (open === "left" ? "show" : "")}>
        <Library
          key={doc.id + ":" + tab}
          {...{
            s,
            tab,
            setTab,
            doc,
            apply,
            projects: saved,
            openProject,
            custom,
            upload,
            patch,
            close,
            steps,
            tour: tourStart,
          }}
          {...{
            newProject,
            copyProject,
            renameProject,
            removeProject,
            importProject,
            exportProject,
          }}
          delPreset={(p) => {
            let next = custom.filter((a) => a !== p);
            store(next);
            set("presets", next);
          }}
        />
      </aside>
      <div
        className="stage"
        ref={stage}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const id = e.dataTransfer.getData("text/plain");
          if (
            e.dataTransfer.files.length === 1 &&
            /\.zip$/i.test(e.dataTransfer.files[0].name)
          )
            transferPackage(e.dataTransfer.files[0]);
          else if (e.dataTransfer.files.length)
            load([...e.dataTransfer.files], "replace");
          else if (urls.has(id) || samples.includes(id) || screens.includes(id))
            patch({ media: [id] });
        }}
      >
        <canvas
          ref={canvas}
          style={{ width, height }}
          width={Math.max(1, Math.round(width * dpr))}
          height={Math.max(1, Math.round(height * dpr))}
          onPointerDown={(e) => {
            const b = e.currentTarget.getBoundingClientRect(),
              x = ((e.clientX - b.left) / b.width) * 100,
              y = ((e.clientY - b.top) / b.height) * 100;
            let i = [...doc.texts, doc.logo].findLastIndex(
              (l) =>
                l &&
                Math.abs(l.y - y) < 10 &&
                Math.abs(l.x - x) < (l.id ? 12 : 35),
            );
            if (i < 0) {
              if (!s.media.length) upload("replace");
              else togglePlay();
              return;
            }
            move.current = i;
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (move.current == null) return;
            let b = e.currentTarget.getBoundingClientRect(),
              o = {
                x: clamp((e.clientX - b.left) / b.width) * 100,
                y: clamp((e.clientY - b.top) / b.height) * 100,
              };
            if (move.current === doc.texts.length)
              update({ logo: { ...doc.logo, ...o } });
            else changeText(move.current, o);
          }}
          onPointerUp={() => (move.current = null)}
        />
        {!s.media.length && (
          <button className="hint" onClick={() => upload("replace")}>
            {t("Add your pictures")}
          </button>
        )}
        {adding && (
          <button className="hint" onClick={() => add(false)}>
            {t("Pick a preset for the new shot")} <X />
          </button>
        )}
      </div>
      <aside className={"inspector " + (open === "right" ? "show" : "")}>
        <Inspector
          key={doc.id}
          {...{
            s,
            patch,
            doc,
            update,
            idx,
            upload,
            trim,
            changeText,
            join,
            setJoin,
            close,
          }}
          preview={() => {
            seek(current);
            play(true);
            setJoin(false);
          }}
          reset={() => apply(initialPreset(s))}
          save={savePreset}
        />
      </aside>
      {open && <button className="scrim" onClick={close} />}
      <footer>
        <div className="transport">
          <Icon
            className="mobile"
            title="Library"
            as={PanelsTopLeft}
            onClick={() => sidebar("left")}
          />
          <Icon title="To start" as={SkipBack} onClick={() => seek(0)} />
          <Icon
            title="Previous frame"
            as={ChevronLeft}
            onClick={() => seek(time.current - 1 / doc.fps)}
          />
          <Icon
            className="play"
            title={playing ? "Pause" : "Play"}
            as={playing ? Pause : Play}
            onClick={togglePlay}
          />
          <Icon
            title="Next frame"
            as={ChevronRight}
            onClick={() => seek(time.current + 1 / doc.fps)}
          />
          <div className="timer" ref={counter}>
            <b ref={timer} /> / {len.toFixed(2)}
          </div>
          <div className="tools">
            <Icon title="Trim" as={Scissors} onClick={trim} />
            <Icon title="Duplicate shot" as={Copy} onClick={duplicate} />
            <Icon
              title="Add a shot"
              as={Plus}
              onClick={() => {
                add(!adding);
                setTab("Library");
                sidebar("left");
              }}
            >
              {t("Shot")}
            </Icon>
            <Icon
              className="mobile"
              title="Settings"
              as={Settings2}
              onClick={() => sidebar("right")}
            />
          </div>
        </div>
        <div
          className="timelineScroll"
          onWheel={(e) => {
            if (Math.abs(e.deltaY) > Math.abs(e.deltaX))
              e.currentTarget.scrollLeft += e.deltaY;
          }}
        >
          <div
            style={{ width: trackWidth }}
            className="timeline"
            ref={bar}
            onPointerDown={(e) => {
              if (e.target.closest("button") || e.target.closest(".clip"))
                return;
              e.currentTarget.setPointerCapture(e.pointerId);
              scrub(e);
            }}
            onPointerMove={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) scrub(e);
            }}
          >
            <div className="ruler">
              {Array.from(
                { length: Math.floor(len / ticks + 0.0001) + 1 },
                (_, i) => (
                  <small
                    key={i}
                    style={{ left: (100 * i * ticks) / len + "%" }}
                  >
                    {+(i * ticks).toFixed(2)}
                    {t("s")}
                  </small>
                ),
              )}
            </div>
            <div className="track">
              {doc.shots.map((a, i) => (
                <div
                  className={"slot " + (idx === i ? "selected" : "")}
                  key={i}
                  style={{ width: (duration(a) / len) * 100 + "%" }}
                >
                  <div
                    className="clip"
                    title={
                      presetLabel(label(a)) +
                      " · " +
                      duration(a).toFixed(2) +
                      t("s")
                    }
                    draggable
                    onDragStart={() => (dragShot.current = i)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (dragShot.current == null) return;
                      let shots = doc.shots.slice();
                      shots.splice(i, 0, ...shots.splice(dragShot.current, 1));
                      update({ shots }, true);
                      index(i);
                      time.current = total(shots.slice(0, i));
                      dragShot.current = null;
                    }}
                    onClick={(e) => {
                      scrub(e);
                      setJoin(false);
                    }}
                    onDoubleClick={trim}
                  >
                    <Preview
                      s={a}
                      strip
                      ratio={doc.w / doc.h}
                      span={Math.max(
                        48,
                        Math.round(((trackWidth * duration(a)) / len) * 1.9),
                      )}
                    />
                    <strong>{presetLabel(label(a))}</strong>
                    <small>
                      {duration(a).toFixed(2)}
                      {t("s")}
                    </small>
                    {doc.shots.length > 1 && (
                      <Icon
                        as={X}
                        title="Delete shot"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeShot(i);
                        }}
                      />
                    )}
                  </div>
                  {i > 0 && (
                    <button
                      className="join"
                      aria-label={t("Transition")}
                      title={t("Transition")}
                      onClick={() => {
                        seek(start(i));
                        index(i);
                        setJoin(true);
                        sidebar("right");
                      }}
                    >
                      {a.join === "Cut" ? "Ⅰ" : "◇"}
                    </button>
                  )}
                </div>
              ))}
            </div>
            {doc.texts.map((l, i) => (
              <div
                className="textClip"
                key={i}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  dragText.current = {
                    x: e.clientX,
                    start: l.start,
                    end: l.end,
                  };
                  play(false);
                }}
                onPointerMove={(e) => {
                  if (!dragText.current) return;
                  const a = dragText.current;
                  const diff = clamp(
                    ((e.clientX - a.x) * len) / bar.current.clientWidth,
                    -a.start,
                    len - a.end,
                  );
                  changeText(i, { start: a.start + diff, end: a.end + diff });
                }}
                onPointerUp={() => (dragText.current = null)}
                onPointerCancel={() => (dragText.current = null)}
                title={l.text}
                style={{
                  top: 82 + i * 6 + "px",
                  left: (l.start / len) * 100 + "%",
                  width:
                    (Math.max(0, Math.min(len, l.end) - l.start) / len) * 100 +
                    "%",
                }}
              />
            ))}
            <i ref={cursor} className="cursor" />
          </div>
        </div>
      </footer>
      {modal && (
        <div
          className="veil"
          onPointerDown={(e) => {
            if (e.target === e.currentTarget && busy == null) show("");
          }}
        >
          <div className="modal fields">
            <Row
              name={
                <h2>
                  {t(
                    modal === "Tour"
                      ? [
                          "Loops from your pictures",
                          "Pick a look",
                          "Make it yours",
                          "Export a loop",
                        ][page]
                      : modal,
                  )}
                </h2>
              }
            >
              {busy == null && (
                <Icon title="Close" as={X} onClick={() => show("")} />
              )}
            </Row>
            {(modal === "Import project" || modal === "Export project") && (
              <>
                <p>
                  {t(
                    modal === "Import project"
                      ? "Checking the package and restoring media…"
                      : "Packing the timeline and media…",
                  )}
                </p>
                <progress value={busy} max={1} />
              </>
            )}
            {modal === "Keyboard shortcuts" &&
              Object.entries({
                "Play / Pause": "Space",
                "Previous / Next frame": "←  →",
                "To start": "Home",
                "Duplicate shot": "⌘ D",
                "Remove shot": "Delete",
                "Undo / Redo": "⌘ Z / ⌘ ⇧ Z",
              }).map(([a, b]) => (
                <Row key={a} name={a}>
                  {t(b)}
                </Row>
              ))}
            {modal === "Trim" && (
              <>
                <Slider
                  name="In"
                  max={s.Duration - s.tail - 0.05}
                  step={0.01}
                  value={s.from}
                  unit="s"
                  set={(from) => patch({ from })}
                />
                <Slider
                  name="Out"
                  min={s.from + 0.05}
                  max={s.Duration}
                  step={0.01}
                  value={s.Duration - s.tail}
                  unit="s"
                  set={(end) => patch({ tail: s.Duration - end })}
                />
                <button
                  className="primary"
                  onClick={() => {
                    show("");
                    seek(current);
                  }}
                >
                  {t("Done")}
                </button>
              </>
            )}
            {modal === "Tour" && (
              <>
                <p>
                  {t(
                    [
                      "Turn your pictures into a seamless motion loop.",
                      "Hover over a preset to preview it, then click to apply.",
                      "Drop media onto the stage. Drag the sliders or edit the camera route.",
                      "Choose a format and frame rate. Your browser encodes the movie locally.",
                    ][page],
                  )}
                </p>
                <button
                  className="primary"
                  onClick={() => (page === 3 ? show("") : tour(page + 1))}
                >
                  {t(page === 3 ? "Done" : "Next")}
                </button>
                <button className="line" onClick={() => upload("replace")}>
                  {t("Start with my pictures")}
                </button>
              </>
            )}
            {modal === "Export" &&
              (busy == null ? (
                <>
                  <Row name="Format">
                    <Seg
                      items={["MP4", "WebM"]}
                      value={fmt}
                      onChange={format}
                    />
                  </Row>
                  <Row name="Resolution">
                    <Seg
                      items={["720p", "1080p", "2K", "4K"]}
                      value={
                        { 720: "720p", 1080: "1080p", 1440: "2K", 2160: "4K" }[
                          res
                        ]
                      }
                      onChange={(v) =>
                        resolution(
                          {
                            "720p": 720,
                            "1080p": 1080,
                            "2K": 1440,
                            "4K": 2160,
                          }[v],
                        )
                      }
                    />
                  </Row>
                  <Row name="Frame rate">
                    <Seg
                      items={[24, 25, 30, 60]}
                      value={doc.fps}
                      onChange={(fps) => update({ fps })}
                    />
                  </Row>
                  <p>
                    {[doc.w, doc.h]
                      .map(
                        (v) =>
                          2 *
                          Math.round((res * v) / Math.min(doc.w, doc.h) / 2),
                      )
                      .join(" × ")}{" "}
                    · {len.toFixed(2)}
                    {t("s")} · {t("Rendered locally")}
                  </p>
                  <button className="primary" onClick={exportVideo}>
                    {t("Export")} {fmt}
                  </button>
                  <button className="line" onClick={() => exportProject(doc)}>
                    <FileArchive />
                    {t("Export project with media")}
                  </button>
                </>
              ) : (
                <>
                  <progress value={busy} max={1} />
                  <button
                    className="line"
                    onClick={() => (cancel.current = true)}
                  >
                    {t("Cancel")} · {Math.round(busy * 100)}%
                  </button>
                </>
              ))}
          </div>
        </div>
      )}
      {msg && <div className="toast">{t(msg)}</div>}
    </main>
  );
}
createRoot(document.getElementById("root")).render(
  <LocaleProvider>
    <App />
  </LocaleProvider>,
);
