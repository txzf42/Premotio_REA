import { useLocale, keywords } from "./locale";
import React, { useRef, useEffect, useState, useMemo } from "react";
import {
  Search,
  ListFilter,
  ArrowLeft,
  Star,
  Check,
  ChevronUp,
  Plus,
  X,
  Copy,
} from "lucide-react";
import { Seg, Icon, MediaGrid } from "./controls";
import {
  preset,
  categories,
  names,
  label,
  dimension,
  duration,
  total,
  samples,
  screens,
} from "./model";
import { draw, prepare } from "./renderer";
const thumbs = new Map();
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
    temp.width = Math.ceil(temp.height * ratio);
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
        else frame(s.name === "Gravity" ? s.Duration * 0.4 : 0);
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
                  frame(s.name === "Gravity" ? s.Duration * 0.4 : 0);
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
    <canvas ref={ref} width={strip ? span : 258} height={strip ? 90 : 344} />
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
  newProject,
  close,
  steps,
  tour,
}) {
  const { t, cn, subtitle, family, presetLabel, projectName } = useLocale();
  const countText = (n) =>
    cn ? n + " 套预设" : n + " preset" + (n === 1 ? "" : "s");
  const [q, search] = useState(""),
    [cat, category] = useState("Carousels"),
    [filter, filterBy] = useState(
      doc.title === "UI showcase"
        ? "UI picks"
        : doc.title === "Presets 51–100"
          ? "51–100"
          : "All",
    ),
    [pop, popup] = useState(false),
    [fav, star] = useState(
      JSON.parse(localStorage.stars || "[]").map((id) =>
        Object.values(categories).flat().includes(id) ? label(id) : id,
      ),
    ),
    [help, helpOpen] = useState(false),
    [detail, select] = useState("");
  const example = doc.shots[0].media.some((id) => screens.includes(id));
  const presets = useMemo(
    () => names.map((n) => preset(n, example ? screens : samples)),
    [example],
  );
  const picks = filter === "UI picks",
    second = filter === "51–100";
  const all = [...custom, ...presets];
  const filtered = all.filter((p) => {
    const id = p.title || label(p);
    const words = id.toLowerCase() + " " + keywords(label(p));
    return (
      words.includes(q.trim().toLowerCase()) &&
      (filter === "All" ||
        filter === dimension(p.name) ||
        (picks && !p.title && names.indexOf(id) < 12) ||
        (second && !p.title && names.indexOf(id) >= 50) ||
        (filter === "Favorites" && fav.includes(id)) ||
        (filter === "Saved" && p.title))
    );
  });
  const scroll = useRef();
  const groups = detail
    ? { [detail]: [detail] }
    : picks || second
      ? { [filter]: Object.values(categories).flat() }
      : { Saved: [], ...categories };
  const deep = detail || q || filter !== "All";
  const resetFilter = (next) => {
    filterBy(next);
    popup(false);
    select("");
    category("Carousels");
  };
  const files = [
    ...new Set([
      ...doc.shots.flatMap((a) => a.media),
      ...projects.flatMap((p) => p.shots.flatMap((a) => a.media)),
    ]),
  ];
  return (
    <>
      <div className="tabs">
        <Seg
          value={tab}
          items={["Library", "Media", "Projects"]}
          onChange={(v) => {
            setTab(v);
            select("");
          }}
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
                  "51–100",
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
                  aria-pressed={picks}
                  onClick={() => {
                    search("");
                    resetFilter(picks ? "All" : "UI picks");
                  }}
                >
                  {t("UI picks")}
                </button>
                <button
                  aria-pressed={second}
                  onClick={() => {
                    search("");
                    resetFilter(second ? "All" : "51–100");
                  }}
                >
                  51–100
                </button>
                {Object.keys(categories).map((a) => (
                  <button
                    key={a}
                    aria-pressed={!picks && !second && a === cat}
                    onClick={(e) => {
                      if (picks || second) resetFilter("All");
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
                  .map(
                    (name) =>
                      list.find(
                        (p) => p.name === name && label(p) === label(s),
                      ) || list.find((p) => p.name === name),
                  )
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
        <div className="scroll content">
          <button className="primary" onClick={newProject}>
            <Plus />
            {t("New project")}
          </button>
          {projects.map((p) => (
            <div key={p.id} className="project">
              <button onClick={() => openProject(p)}>
                <Preview s={p.shots[0]} />
                <div>
                  {projectName(p)}
                  <small>
                    {p.shots.length}
                    {cn ? " 个镜头" : " shots"} · {total(p.shots).toFixed(1)}
                    {t("s")}
                  </small>
                </div>
              </button>
              <Icon
                as={Copy}
                title="Duplicate project"
                onClick={() => copyProject(p)}
              />
              <Icon
                as={X}
                title="Delete project"
                onClick={() => removeProject(p)}
              />
            </div>
          ))}
        </div>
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
