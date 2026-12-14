import { useLocale, keywords } from "./locale";
import React, { useRef, useEffect, useState } from "react";
import {
  Search,
  ListFilter,
  ArrowLeft,
  Star,
  Check,
  ChevronUp,
  Plus,
  X,
  Ellipsis,
  Trash2,
  FileArchive,
  FolderInput,
} from "lucide-react";
import { Seg, Icon, MediaGrid } from "./controls";
import {
  preset,
  categories,
  names,
  batches,
  label,
  dimension,
  duration,
} from "./model";
import { draw, prepare, urls } from "./renderer";
// 预设库不读取任何项目状态，演示素材与适配参数只保存在演示自己的镜头中。
const presets = names.map((id) => preset(id));
const thumbs = new Map();
// 落卡和聚合镜头从空场开始，静态封面取成形阶段。
const posterTime = (s) =>
  s.name === "Gravity" || s["Build in / out"]
    ? s.Duration * 0.4
    : s.Mode === "Assemble"
      ? (s.Duration * 0.5) / s.Rounds
      : 0;
export function Preview({ s, strip = false, ratio = 0.75, span = 1240 }) {
  const ref = useRef(),
    hover = useRef(false);
  useEffect(() => {
    const canvas = ref.current,
      c = canvas.getContext("2d"),
      temp = document.createElement("canvas"),
      doc = { shots: [s], texts: [], w: ratio, h: 1 };
    let live = true,
      id,
      at = -1,
      start = 0;
    const key = JSON.stringify([s, strip, ratio, canvas.width]);
    temp.height = canvas.height;
    temp.width = strip ? Math.ceil(temp.height * ratio) : canvas.width;
    function frame(t) {
      const count = strip
        ? Math.min(40, Math.ceil(canvas.width / (canvas.height * ratio)))
        : 1;
      for (let j = 0; j < count; j++) {
        draw(temp, doc, strip ? (j / count) * duration(s) : t, "thumbnail");
        c.drawImage(temp, Math.round(j * canvas.height * ratio), 0);
      }
    }
    function tick(ts) {
      if (!live) return;
      if (!hover.current) {
        if (thumbs.has(key)) c.drawImage(thumbs.get(key), 0, 0);
        else frame(posterTime(s));
        return;
      }
      if (!start) start = ts;
      const tickFrame = Math.round(((ts - start) * 60) / 1000);
      if (tickFrame !== at) {
        at = tickFrame;
        frame((tickFrame / 60) % duration(s));
      }
      id = requestAnimationFrame(tick);
    }
    function enter() {
      if (!strip && thumbs.has(key)) {
        cancelAnimationFrame(id);
        start = 0;
        at = -1;
        hover.current = true;
        id = requestAnimationFrame(tick);
      }
    }
    function leave() {
      hover.current = false;
    }
    canvas.onmouseenter = enter;
    canvas.onmouseleave = leave;
    let delay;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        delay = setTimeout(
          () =>
            prepare(doc)
              .then(() => {
                if (!live) return;
                if (!thumbs.has(key)) {
                  frame(posterTime(s));
                  let cached = document.createElement("canvas");
                  cached.width = canvas.width;
                  cached.height = canvas.height;
                  cached.getContext("2d").drawImage(canvas, 0, 0);
                  if (thumbs.size > 65)
                    thumbs.delete(thumbs.keys().next().value);
                  thumbs.set(key, cached);
                } else c.drawImage(thumbs.get(key), 0, 0);
              })
              .catch(console.warn),
          strip ? 180 : 0,
        );
      },
      { rootMargin: "300px" },
    );
    observer.observe(canvas);
    return () => {
      live = false;
      observer.disconnect();
      clearTimeout(delay);
      cancelAnimationFrame(id);
    };
  }, [s, strip, ratio, span]);
  return (
    <canvas
      ref={ref}
      width={strip ? span : Math.min(344, Math.round(344 * ratio))}
      height={strip ? 90 : Math.min(344, Math.round(344 / ratio))}
    />
  );
}
export function Library({
  tab,
  setTab,
  s,
  apply,
  projects,
  doc,
  openProject,
  removeProject,
  upload,
  patch,
  add,
  custom,
  delPreset,
  copyProject,
  renameProject,
  importProject,
  exportProject,
  newProject,
  close,
  steps,
  tour,
}) {
  const { t, cn, subtitle, family, presetLabel } = useLocale();
  const countText = (n) =>
    cn ? n + " 套预设" : n + " preset" + (n === 1 ? "" : "s");
  const [q, search] = useState(""),
    [cat, category] = useState(""),
    [filter, filterBy] = useState("All"),
    [pop, popup] = useState(false),
    [fav, star] = useState(
      JSON.parse(localStorage.stars || "[]").map((id) =>
        Object.values(categories).flat().includes(id) ? label(id) : id,
      ),
    ),
    [help, helpOpen] = useState(false),
    [detail, select] = useState("");
  const picks = filter === "UI picks",
    batch = batches.find((b) => b.title === filter);
  const all = [...custom, ...presets];
  const filtered = all.filter((p) => {
    const id = p.title || label(p);
    if (detail && (p.title || p.name !== detail)) return false;
    const words = id.toLowerCase() + " " + keywords(label(p));
    return (
      words.includes(q.trim().toLowerCase()) &&
      (filter === "All" ||
        filter === dimension(p.name) ||
        (picks && !p.title && names.indexOf(id) < 12) ||
        (batch && !p.title && batch.ids.includes(id)) ||
        (filter === "Favorites" && fav.includes(id)) ||
        (filter === "Saved" && p.title))
    );
  });
  const scroll = useRef();
  const groups = detail
    ? { [detail]: [detail] }
    : picks || batch
      ? { [filter]: Object.values(categories).flat() }
      : { Saved: [], ...categories };
  const deep = detail || q || filter !== "All";
  const resetFilter = (next) => {
    filterBy(next);
    popup(false);
    select("");
    category("");
  };
  // 素材库展示本机上传文件，内置样例仅在当前镜头的素材槽内显示。
  const files =
    tab === "Media"
      ? [...urls.keys()].filter((id) => /^(image|video):/.test(id))
      : [];
  return (
    <>
      <div className="tabs">
        <Seg
          value={tab}
          items={["Library", "Media", "Projects"]}
          onChange={setTab}
        />
        <Icon className="mobile" as={X} title="Close library" onClick={close} />
      </div>
      <div className="title">
        <h2>{t(tab)}</h2>
        <small>
          {tab === "Library"
            ? filtered.length
            : tab === "Projects"
              ? projects.length
              : files.length}
        </small>
      </div>
      {tab === "Library" ? (
        <>
          <div className="searchBox">
            <div className="flex">
              <label>
                <Search />
                <input
                  type="search"
                  placeholder={t("Search presets")}
                  value={q}
                  onChange={(e) => {
                    select("");
                    search(e.target.value);
                  }}
                />
              </label>
              <Icon
                className={"filter " + (filter !== "All" ? "active" : "")}
                title="Filter"
                as={ListFilter}
                onClick={() => popup(!pop)}
              />
            </div>
            {pop && (
              <div className="popup">
                {[
                  "All",
                  "UI picks",
                  ...batches.map((b) => b.title),
                  "Favorites",
                  "Saved",
                  "2D",
                  "3D",
                ].map((f) => (
                  <button
                    key={t(f)}
                    onClick={() => {
                      resetFilter(f);
                    }}
                  >
                    {t(f)}
                    {filter === f && <Check />}
                  </button>
                ))}
              </div>
            )}
            {detail ? (
              <div className="back">
                <button onClick={() => select("")}>
                  <ArrowLeft />
                  {family(detail)}
                </button>
                <small>
                  {countText(
                    filtered.filter((p) => !p.title && p.name === detail)
                      .length,
                  )}
                </small>
              </div>
            ) : (
              <div
                className="cats"
                onWheel={(e) => (e.currentTarget.scrollLeft += e.deltaY)}
              >
                <button
                  aria-pressed={!deep && !cat}
                  onClick={() => {
                    resetFilter("All");
                    search("");
                    category("");
                    scroll.current?.scrollTo(0, 0);
                  }}
                >
                  {t("All")}
                </button>
                <button
                  aria-pressed={picks}
                  onClick={() => {
                    search("");
                    resetFilter(picks ? "All" : "UI picks");
                  }}
                >
                  {t("UI picks")}
                </button>
                {batches.map(({ title }) => (
                  <button
                    key={title}
                    aria-pressed={title === filter}
                    onClick={() => {
                      search("");
                      resetFilter(title === filter ? "All" : title);
                    }}
                  >
                    {title}
                  </button>
                ))}
                {Object.keys(categories).map((a) => (
                  <button
                    key={a}
                    aria-pressed={!picks && !batch && a === cat}
                    onClick={(e) => {
                      if (picks || batch) resetFilter("All");
                      category(a);
                      e.target.scrollIntoView({
                        block: "nearest",
                        inline: "center",
                      });
                      requestAnimationFrame(() =>
                        scroll.current
                          ?.querySelector('[data-cat="' + a + '"]')
                          ?.scrollIntoView({
                            behavior: "smooth",
                            block: "start",
                          }),
                      );
                    }}
                  >
                    {t(a)}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div ref={scroll} key={detail + filter + q} className="scroll shelf">
            {Object.entries(groups).map(([group, members]) => {
              let list = filtered.filter((p) =>
                p.title ? group === "Saved" : members.includes(p.name),
              );
              if (!deep && group !== "Saved")
                list = members
                  .map((name) => list.find((p) => p.name === name))
                  .filter(Boolean);
              return list.length ? (
                <div key={group} data-cat={group}>
                  {!detail && <h4>{t(group)}</h4>}
                  <div className="tiles">
                    {list.map((p) => {
                      const id = p.title || label(p),
                        count = presets.filter((a) => a.name === p.name).length,
                        current = p.title
                          ? p.title === s.title
                          : deep
                            ? label(p) === label(s)
                            : p.name === s.name,
                        direct = deep || p.title;
                      return (
                        <div
                          key={id}
                          className={"tile " + (!direct ? "stack" : "")}
                        >
                          <button
                            onClick={() => {
                              if (!direct) select(p.name);
                              else {
                                apply(p);
                                close();
                              }
                            }}
                          >
                            <Preview s={p} />
                            {current && (
                              <span className="badge">
                                <Check /> {t("In use")}
                              </span>
                            )}
                            <strong>
                              {p.title ||
                                (direct ? presetLabel(id) : family(p.name))}
                            </strong>
                            <span>
                              {direct
                                ? (!p.title && subtitle(id)
                                    ? subtitle(id) + " · "
                                    : "") +
                                  p.Duration +
                                  t("s")
                                : countText(count)}
                            </span>
                          </button>
                          {direct && (
                            <Icon
                              title={
                                p.title
                                  ? "Remove saved preset"
                                  : fav.includes(id)
                                    ? "Unfavorite"
                                    : "Favorite"
                              }
                              className={
                                "star " + (fav.includes(id) ? "on" : "")
                              }
                              as={p.title ? X : Star}
                              onClick={() => {
                                if (p.title) return delPreset(p);
                                let a = fav.includes(id)
                                  ? fav.filter((x) => x !== id)
                                  : [...fav, id];
                                star(a);
                                localStorage.stars = JSON.stringify(a);
                              }}
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : null;
            })}
            {!filtered.length && <p>{t("No matching presets")}</p>}
          </div>
        </>
      ) : tab === "Media" ? (
        <div className="scroll content">
          <button className="primary" onClick={() => upload("replace")}>
            {t("Upload media")}
          </button>
          <p>{t("Choose a picture to add it to this shot.")}</p>
          <MediaGrid
            items={files}
            choose={(id) => patch({ media: [...s.media, id] })}
            upload={() => upload("media")}
          />
          <h4>{t("IN THIS SHOT")}</h4>
          <MediaGrid
            items={s.media}
            upload={(i) => upload("media", i)}
            onChange={(media) => patch({ media })}
          />
        </div>
      ) : (
        <Projects
          {...{
            projects,
            doc,
            openProject,
            newProject,
            copyProject,
            renameProject,
            importProject,
            exportProject,
            removeProject,
          }}
        />
      )}
      {tab === "Library" && !localStorage.hideHelp && (
        <div className="help">
          <button onClick={() => helpOpen(!help)}>
            <Check /> {t("Getting started")}{" "}
            <small>
              {steps.length}
              {cn ? " / 4" : " of 4"}
            </small>
            <ChevronUp />
          </button>
          {help && (
            <>
              <button onClick={tour}>{t("Take the 30-second tour")}</button>
              {[
                "Pick a look",
                "Add your pictures",
                "Make it yours",
                "Export a loop",
              ].map((a, i) => (
                <span key={i}>
                  {steps.includes(i) ? "✓" : "○"} {t(a)}
                </span>
              ))}
              <button
                onClick={() => {
                  localStorage.hideHelp = "1";
                  helpOpen(false);
                }}
              >
                {t("Dismiss")}
              </button>
            </>
          )}
        </div>
      )}
    </>
  );
}

// 列表仅按用户的编辑时间排序，把当前项目固定在最前，避免浏览历史改变存档。
function Projects({
  projects,
  doc,
  openProject,
  newProject,
  copyProject,
  renameProject,
  importProject,
  exportProject,
  removeProject,
}) {
  const { t, cn, projectName } = useLocale();
  const [query, search] = useState("");
  const [editing, edit] = useState("");
  const [name, setName] = useState("");
  const list = projects
    .filter((p) =>
      projectName(p).toLowerCase().includes(query.trim().toLowerCase()),
    )
    .sort(
      (a, b) =>
        Number(b.id === doc.id) - Number(a.id === doc.id) ||
        b.modified - a.modified,
    );
  const today = new Date().toDateString();
  function date(value) {
    if (!value) return "";
    const d = new Date(value);
    return new Intl.DateTimeFormat(
      cn ? "zh-CN" : "en-GB",
      d.toDateString() === today
        ? { hour: "2-digit", minute: "2-digit", hour12: false }
        : {
            month: "short",
            day: "numeric",
            ...(d.getFullYear() !== new Date().getFullYear()
              ? { year: "numeric" }
              : {}),
          },
    ).format(d);
  }
  return (
    <>
      <div className="searchBox projectSearch">
        <div className="projectActions">
          <button className="primary" onClick={newProject}>
            <Plus />
            {t("New project")}
          </button>
          <button className="line" onClick={importProject}>
            <FolderInput />
            {t("Import project")}
          </button>
        </div>
        <label>
          <Search />
          <input
            type="search"
            aria-label={t("Search projects")}
            placeholder={t("Search projects")}
            value={query}
            onChange={(e) => {
              edit("");
              search(e.target.value);
            }}
          />
        </label>
      </div>
      <div className="scroll projectList">
        {list.map((p) => {
          const title = projectName(p) || t("Untitled loop");
          const current = p.id === doc.id;
          const expanded = editing === p.id;
          return (
            <div className="projectItem" key={p.id}>
              <div
                className="project"
                aria-current={current ? "true" : undefined}
              >
                <button
                  title={current ? t("Open now") : title}
                  onClick={() => openProject(p)}
                >
                  <Preview s={p.shots[0]} ratio={p.w / p.h} />
                  <div className="projectInfo">
                    <strong>{title}</strong>
                    <small>
                      {date(p.modified)} · {p.shots.length}
                      {cn
                        ? " 个镜头"
                        : p.shots.length === 1
                          ? " shot"
                          : " shots"}{" "}
                      · {p.ratio}
                    </small>
                    {current && (
                      <span>
                        <Check />
                        {t("Open now")}
                      </span>
                    )}
                  </div>
                </button>
                <Icon
                  as={FileArchive}
                  title={t("Export project") + " · " + title}
                  onClick={() => exportProject(current ? doc : p)}
                />
                <Icon
                  as={Ellipsis}
                  title={t("Manage project") + " · " + title}
                  aria-expanded={expanded}
                  onClick={() => {
                    edit(expanded ? "" : p.id);
                    setName(title);
                  }}
                />
              </div>
              {expanded && (
                <form
                  className="projectEdit"
                  onKeyDown={(e) => {
                    if (e.key === "Escape") edit("");
                  }}
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!name.trim()) return;
                    renameProject(p, name.trim());
                    edit("");
                  }}
                >
                  <label>
                    {t("Name")}
                    <input
                      autoFocus
                      onFocus={(e) => e.target.select()}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                    />
                  </label>
                  <div className="flex">
                    <Icon
                      as={Trash2}
                      type="button"
                      title={t("Delete project")}
                      onClick={() => removeProject(p)}
                    />
                    <button
                      type="button"
                      className="line"
                      onClick={() => copyProject(p)}
                    >
                      {t("Duplicate")}
                    </button>
                    <button
                      type="submit"
                      className="primary"
                      disabled={!name.trim()}
                    >
                      {t("Rename")}
                    </button>
                  </div>
                </form>
              )}
            </div>
          );
        })}
        {!list.length && (
          <p>
            {t(
              projects.length
                ? "No matching projects"
                : "Edit a shot to save your first project.",
            )}
          </p>
        )}
        <p className="deviceNote">
          {t("Saved in this browser on this device.")}{" "}
          {t("Export a project with its media to move it to another device.")}
        </p>
      </div>
    </>
  );
}
