import { useLocale } from "./locale";
import { catalog, localFonts } from "./fonts";
import React, { useState, useRef } from "react";
import {
  ChevronDown,
  ChevronRight,
  Plus,
  RotateCcw,
  BookmarkPlus,
  X,
  Image,
  Type,
  Music,
  Upload,
  ArrowLeft,
} from "lucide-react";
import {
  initialPreset,
  sameValue,
  sections,
  options,
  range,
  label,
  dimension,
  clamp,
  transitions,
  total,
  ease,
} from "./model";
import { url } from "./renderer";
export function Icon({ as: I, title, onClick, children, ...props }) {
  const { t } = useLocale();
  return (
    <button title={t(title)} aria-label={t(title)} onClick={onClick} {...props}>
      <I size={15} />
      {children}
    </button>
  );
}
export function Seg({ items, value, onChange }) {
  const { t } = useLocale();
  return (
    <div className="seg">
      {items.map((a) => (
        <button key={a} aria-pressed={value === a} onClick={() => onChange(a)}>
          {t(a)}
        </button>
      ))}
    </div>
  );
}
export function Row({ name, children }) {
  const { t } = useLocale();
  return (
    <div className="row">
      <span>{t(name)}</span>
      {children}
    </div>
  );
}
export function Select({ name, items, value, set }) {
  const { t } = useLocale();
  return (
    <select
      aria-label={t(name)}
      value={value}
      onChange={(e) => set(e.target.value)}
    >
      {items.map((a) => (
        <option key={a} value={a}>
          {t(a)}
        </option>
      ))}
    </select>
  );
}
export function Switch({ value, set, name }) {
  const { t } = useLocale();
  return (
    <button
      role="switch"
      aria-label={t(name)}
      aria-checked={!!value}
      onClick={() => set(!value)}
    />
  );
}
export function Color({ value, set, name, dot }) {
  const { t } = useLocale();
  return (
    <Row
      name={
        <>
          {dot}
          {t(name)}
        </>
      }
    >
      <label className="color">
        <input
          aria-label={t(name)}
          type="color"
          value={value}
          onChange={(e) => set(e.target.value)}
        />
        {value}
      </label>
    </Row>
  );
}
export function Slider({
  name,
  min = 0,
  max = 100,
  step = 1,
  value,
  set,
  dot,
  unit = "",
}) {
  const { t, cn } = useLocale();
  const caption =
    cn && name === "In" ? "入点" : cn && name === "Out" ? "出点" : t(name);
  const [edit, editing] = useState(false),
    digits = step === 0.01 ? 2 : step === 0.1 ? 1 : 0;
  return (
    <div className="slider" onDoubleClick={() => editing(true)}>
      <i style={{ width: 9 + 89 * clamp((value - min) / (max - min)) + "%" }} />
      <span>
        {dot}
        {caption}
      </span>
      <input
        aria-label={caption}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => set(+e.target.value)}
      />
      {edit ? (
        <input
          autoFocus
          type="number"
          defaultValue={value}
          step={step}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.target.blur();
          }}
          onBlur={(e) => {
            set(
              clamp(
                step === 1 ? Math.round(+e.target.value) : +e.target.value,
                min,
                max,
              ),
            );
            editing(false);
          }}
        />
      ) : (
        <b onClick={() => editing(true)}>
          {value.toFixed(digits)}
          {t(unit)}
        </b>
      )}
    </div>
  );
}
function Fold({ name, open, children }) {
  const { t } = useLocale();
  const [show, toggle] = useState(open);
  return (
    <section>
      <button
        aria-expanded={!!show}
        className="fold"
        onClick={() => toggle(!show)}
      >
        {t(name)}
        {show ? <ChevronDown /> : <ChevronRight />}
      </button>
      {show && <div className="fields">{children}</div>}
    </section>
  );
}
export function MediaGrid({ items, onChange, upload, choose }) {
  const drag = useRef();
  return (
    <div className="media">
      {items.map((id, i) => (
        <div
          key={id + i}
          draggable
          onDragStart={(e) => {
            drag.current = i;
            e.dataTransfer.setData("text/plain", id);
          }}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (!onChange || drag.current == null) return;
            let a = items.slice();
            a.splice(i, 0, ...a.splice(drag.current, 1));
            onChange(a);
            drag.current = null;
          }}
          onDragEnd={() => (drag.current = null)}
          onClick={() => (choose ? choose(id) : upload(i))}
        >
          {id.startsWith("video:") ? (
            <video src={url(id)} />
          ) : (
            <img src={url(id)} alt={id.split("/").pop()} />
          )}
          <small>{i + 1}</small>
          {onChange && (
            <Icon
              as={X}
              title="Remove"
              onClick={(e) => {
                e.stopPropagation();
                onChange(items.filter((_, j) => j !== i));
              }}
            />
          )}
        </div>
      ))}
      <Icon as={Plus} title="Add pictures" onClick={() => upload()} />
    </div>
  );
}
function Route({ route, set, dot }) {
  const { t, cn } = useLocale();
  const xy = (i) => [(i % 7) * 10 + 5, Math.floor(i / 7) * 10 + 5];
  return (
    <>
      <span>
        {dot}
        {t("Camera route")}
      </span>
      <div className="route">
        {Array.from({ length: 49 }, (_, i) => (
          <button
            key={i}
            className={route.at(-1) === i ? "last" : ""}
            aria-pressed={route.includes(i)}
            onClick={() =>
              set(
                route.includes(i)
                  ? route.filter((j) => j !== i)
                  : [...route, i],
              )
            }
          >
            {route.flatMap((v, j) => (v === i ? [j + 1] : [])).join(",")}
          </button>
        ))}
        <svg viewBox="0 0 70 70">
          <polyline
            points={route.map(xy).join(" ")}
            fill="none"
            stroke="currentColor"
            strokeWidth=".58"
          />
        </svg>
      </div>
      <Row name={route.length + (cn ? " 个停靠点" : " stops")}>
        <button onClick={() => set([])}>{t("Start over")}</button>
      </Row>
    </>
  );
}
function Curve({ s, patch }) {
  const curve = s.curve,
    drag = useRef();
  return (
    <>
      <Select
        name="Easing"
        value={s.Ease}
        set={(Ease) => patch({ Ease })}
        items={[
          "none",
          "sine.inOut",
          "back.out",
          "expo.inOut",
          "expo.out",
          ...[1, 2, 3, 4].flatMap((i) =>
            ["in", "out", "inOut"].map((e) => "power" + i + "." + e),
          ),
          "Bezier",
        ]}
      />
      <svg
        className="curve"
        viewBox="-7 -7 114 114"
        onPointerMove={(e) => {
          if (drag.current == null) return;
          let b = e.currentTarget.getBoundingClientRect(),
            a = curve.slice();
          a[drag.current] = clamp(
            ((e.clientX - b.left) / b.width) * 1.14 - 0.07,
          );
          a[drag.current + 1] = clamp(
            1.07 - ((e.clientY - b.top) / b.height) * 1.14,
          );
          patch({ curve: a });
        }}
        onPointerUp={() => (drag.current = null)}
      >
        <polyline
          fill="none"
          stroke="currentColor"
          points={Array.from({ length: 101 }, (_, i) => [
            i,
            100 - ease(i / 100, s) * 100,
          ]).join(" ")}
        />
        {s.Ease === "Bezier" &&
          [0, 2].map((i) => (
            <g key={i}>
              <line
                x1={i ? 100 : 0}
                y1={i ? 0 : 100}
                x2={curve[i] * 100}
                y2={100 - curve[i + 1] * 100}
                stroke="#9354ff"
              />
              <circle
                cx={curve[i] * 100}
                cy={100 - curve[i + 1] * 100}
                r="4"
                fill="#9354ff"
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  drag.current = i;
                }}
              />
            </g>
          ))}
      </svg>
    </>
  );
}
function visibleControl(s, k) {
  if (s.name === "Juggle") {
    if (k === "Places") return s.Mode === "Places";
    if (
      [
        "Spread",
        "Size variation",
        "Seed",
        "Spin",
        "Throw height",
        "Time in the air",
        "All at once",
      ].includes(k)
    )
      return s.Mode === "Toss";
  }
  if (s.name === "Globe") {
    if (["Spin axis", "Steps per turn"].includes(k))
      return s.Motion === "Continuous";
    if (k === "Stops") return s.Motion === "Stepped";
    if (k === "Back faces") return s.Facing === "Radial";
  }
  if (s.name === "Trail") {
    if (["Far scale", "Near scale", "Focus reach", "Focus"].includes(k))
      return s.Mode === "Ring";
    if (
      [
        "Time on screen",
        "Pop from",
        "Fall away",
        "Birth blur",
        "Effect",
      ].includes(k)
    )
      return s.Mode === "Trail";
    if (["Effect amount", "Seed"].includes(k))
      return s.Mode === "Trail" && options.Effect.indexOf(s.Effect) > 3;
  }

  if (s.name === "Tour") {
    if (["Circle radius", "Camera height"].includes(k))
      return s["Camera path"] === "Circle";
    if (["Stops (0 = every card)", "Pull back"].includes(k))
      return s["Camera path"] === "Walk";
  }
  if (s.name === "Flicker") {
    if (k.startsWith("Scale ")) return s.Change === "Scale";
    if (k.startsWith("Drift ")) return s.Change === "Drift";
  }
  if (s.name === "Mosaic") {
    if (["Rounds", "Scatter", "Order"].includes(k))
      return s.Mode === "Assemble";
    if (k === "Visible share") return s.Mode === "Pop";
    if (k === "Dimming") return s.Mode === "Spotlight";
  }
  if (s.name === "Track") {
    if (["Track height", "Corner bend"].includes(k))
      return s.Track === "Racetrack";
    if (["Outer ring width", "Hero scale", "Banking", "Hero float"].includes(k))
      return s.Track === "Disk";
    if (["Tube radius", "Centre squeeze", "Dives per lap"].includes(k))
      return s.Track === "Torus";
  }
  if (s.name === "Wipe") {
    if (["Edge angle", "Edge glow"].includes(k)) return s.Shape === "Angle";
    if (k === "Feather") return s.Shape === "Edge";
    if (["Parts", "Spread"].includes(k))
      return ["Tiles", "Blinds"].includes(s.Shape);
  }
  return true;
}
export function Inspector({
  s,
  patch,
  doc,
  update,
  upload,
  reset,
  save,
  trim,
  join,
  setJoin,
  idx,
  preview,
  changeText,
  close,
}) {
  const { t, cn, presetLabel, family } = useLocale();
  const base = React.useMemo(
    () => initialPreset(s),
    [s.name, s.presetId, s.fittedDemo, s.initial, s.media],
  );
  // 旧存档没有新增字段时，按原先所用的显示方式判断。
  const changed = (key) =>
    !sameValue(
      s[key] ?? { "Image fit": "Fill", Lane: "Horizontal" }[key] ?? base[key],
      base[key],
    );
  const fields = [
    ...sections[s.name].filter(Boolean).flatMap((a) => a.split("|")),
    "Cycles",
    "Duration",
    "Stagger",
    "Hold",
    "Offset",
    "Ease",
    "curve",
    "Lane",
    "Distortion",
    "Polarity",
    "Amount",
    "Reach",
    "Smear",
    "Split",
    "With motion",
    "Card aspect",
    "Background",
    "Color",
    "End",
    "Gradient angle",
    "Grain",
    "Opacity",
    "from",
    "tail",
    "bg",
  ].map((k) => (k === "Camera route" ? "route" : k));
  const customized = fields.some(changed);
  function resetDot(name, ...keys) {
    if (!keys.length) keys = [name];
    if (!keys.some(changed)) return null;
    const reset = () => {
      const values = Object.fromEntries(keys.map((k) => [k, base[k]]));
      if (name === "Duration" && s.from + s.tail >= base.Duration)
        Object.assign(values, { from: 0, tail: 0 });
      patch(values, true, true);
    };
    return (
      <button
        type="button"
        className="resetDot"
        title={(cn ? "重置" : "Reset ") + t(name)}
        aria-label={(cn ? "重置" : "Reset ") + t(name)}
        onPointerDown={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
        onClick={reset}
      />
    );
  }
  const n = s.name,
    r = range(n),
    field = (k) => {
      const v = s[k] ?? base[k],
        set = (x) => patch({ [k]: x });
      if (k === "Camera route")
        return (
          <Route
            key={k}
            dot={resetDot(k, "route")}
            route={s.route}
            set={(route) => patch({ route })}
          />
        );
      if (["Offsets", "Lane speed"].includes(k))
        return (
          <React.Fragment key={k}>
            <span>
              {resetDot(k)}
              {t(k)}
            </span>
            <div className="nums">
              {v.slice(0, s.Lanes).map((x, i) => (
                <label key={i}>
                  {i + 1}
                  <input
                    type="number"
                    value={x}
                    min={k === "Offsets" ? -100 : 0}
                    max={k === "Offsets" ? 100 : 10}
                    onChange={(e) =>
                      set(
                        v.map((y, j) =>
                          j === i
                            ? clamp(
                                +e.target.value,
                                k === "Offsets" ? -100 : 0,
                                k === "Offsets" ? 100 : 10,
                              )
                            : y,
                        ),
                      )
                    }
                  />
                  {k === "Offsets" ? "%" : "×"}
                </label>
              ))}
            </div>
          </React.Fragment>
        );
      if (k.includes("colour"))
        return <Color dot={resetDot(k)} key={k} name={k} value={v} set={set} />;
      if (r[k]) {
        const [, min, max] = r[k];
        const unit =
          (n === "Globe" && k === "Corner radius") ||
          (n === "Proximity" &&
            ["Far size", "Focus reach", "Pan range"].includes(k)) ||
          (n === "Paper" &&
            [
              "Spread",
              "Wind",
              "Gusts",
              "Turbulence",
              "Curl",
              "Flutter",
            ].includes(k)) ||
          (n === "Hole" &&
            [
              "Ring",
              "Curl",
              "Flutter",
              "Lens",
              "Rays by the hole",
              "Rays at the edges",
            ].includes(k)) ||
          (n === "Juggle" && ["Throw height", "Spread"].includes(k)) ||
          k === "Effect amount"
            ? "%"
            : k === "Flight"
              ? "s"
              : k === "Lean" ||
                  k === "Ring tip" ||
                  (k === "Spin" && n === "Juggle")
                ? "°"
                : [
                      "Flight depth",
                      "Tunnel start",
                      "Tunnel end",
                      "Camera position",
                    ].includes(k) ||
                    (k === "Focus reach" && n === "Trail") ||
                    (k === "Spread" && n === "Field")
                  ? "px"
                  : [
                        "Steps per turn",
                        "Steps per pass",
                        "Turns per loop",
                        "Laps per loop",
                      ].includes(k)
                    ? ""
                    : (n === "Orbit" &&
                          ["Radius", "Card size", "Corner radius"].includes(
                            k,
                          )) ||
                        k === "Scale amount"
                      ? "%"
                      : n === "Tour" &&
                          ["Room width", "Room depth", "Pull back"].includes(k)
                        ? "px"
                        : n === "Orbit" && k === "Roll"
                          ? "°"
                          : n === "Collage" && k === "Pull back"
                            ? "×"
                            : n === "Flyby" && ["Travel", "Sink"].includes(k)
                              ? "px"
                              : n === "Collage" &&
                                  ["Gap", "Fill", "Depth in flight"].includes(k)
                                ? "%"
                                : (k === "Card size" &&
                                      [
                                        "Stack",
                                        "Bloom",
                                        "Snap",
                                        "Frames",
                                      ].includes(n)) ||
                                    [
                                      "Page size",
                                      "Resting curl",
                                      "Turn bend",
                                      "Light",
                                      "Ambient",
                                      "Curvature",
                                      "Full size",
                                      "Settle zoom",
                                      "Frame size",
                                      "Size",
                                      "Image size",
                                      "Feather",
                                      "Box size",
                                      "Motion blur",
                                      "Travel",
                                      "Drift amount",
                                      "Pivot",
                                      "Swing scale",
                                      "Lens length",
                                      "Zoom",
                                    ].includes(k) ||
                                    (k === "Spread" && n === "Parallax")
                                  ? "%"
                                  : (k === "Spread" && n === "Bloom") ||
                                      /Bank|Turn$|turn|twist|lean|Spin in|Pitch|Yaw|^Tilt$|^Bend$/.test(
                                        k,
                                      )
                                    ? "°"
                                    : /Rest|Drop every/.test(k)
                                      ? "s"
                                      : /Angle|tilt|Rotate|Twist|Elevation|angle/.test(
                                            k,
                                          )
                                        ? "°"
                                        : /Shift|Perspective|Flat|speed|Weave|Spacing|Plane size|Breathing gaps|Reflection|Pull back|Path (width|height)|Row height|Thumbnail|Focus size|Amount|Reach/.test(
                                              k,
                                            ) ||
                                            (k === "Gap" && n === "Marquee")
                                          ? "%"
                                          : /Duration|Offset/.test(k)
                                            ? "s"
                                            : /scale|Slab size|Pop|squeeze/.test(
                                                  k,
                                                )
                                              ? "×"
                                              : /size|radius|Gap|Width|Height|distance|Distance|Radius|bow|height|gap|Fall|blur|Smear|Split/.test(
                                                    k,
                                                  )
                                                ? "px"
                                                : "";
        const step = ["Coils", "Flight", "Ring tip"].includes(k)
          ? 0.1
          : ["Spin", "Drop every", "Rest", "Layers alive"].includes(k) ||
              (max <= 3 && min < 1 && !["Turns", "Rolls per shot"].includes(k))
            ? 0.01
            : k === "Offset"
              ? 0.01
              : /Duration|Shift|tilt|Twist|Elevation|Angle|angle/.test(k) ||
                  (k === "Gap" && n === "Marquee")
                ? 0.1
                : 1;
        return (
          <Slider
            key={k}
            dot={resetDot(k)}
            {...{ min, max, name: k, value: v, step, unit }}
            set={(x) =>
              k === "Duration"
                ? patch({ Duration: x, from: 0, tail: 0 })
                : set(x)
            }
          />
        );
      }
      const items =
        k === "Facing" && ["Spiral", "Globe"].includes(n)
          ? ["Camera", "Radial"]
          : k === "Card rotation" && n === "Rings"
            ? ["Upright", "Radial"]
            : k === "Mode" && n === "Juggle"
              ? ["Toss", "Places"]
              : k === "Mode" && n === "Mosaic"
                ? ["Assemble", "Pop", "Spotlight"]
                : k === "Axis" && n === "Spin"
                  ? ["X", "Y"]
                  : k === "Direction" && n === "Stack"
                    ? ["Up", "Down", "Left", "Right", "Diagonal"]
                    : k === "Direction" &&
                        ["Carousel", "Deck", "Flip", "Wipe"].includes(n)
                      ? ["Up", "Down", "Left", "Right"]
                      : options[k];
      return (
        <Row
          key={k}
          name={
            <>
              {resetDot(k)}
              {t(
                k === "Distortion"
                  ? "Effect"
                  : k === "Polarity"
                    ? "Direction"
                    : k === "Background"
                      ? ""
                      : k,
              )}
            </>
          }
        >
          {items ? (
            items.length > 4 ||
            [
              "Effect",
              "Path",
              "Card aspect",
              "Steady drift",
              "Layout",
            ].includes(k) ? (
              <Select items={items} name={k} value={v} set={set} />
            ) : (
              <Seg items={items} value={v} onChange={set} />
            )
          ) : (
            <Switch name={k} value={v} set={set} />
          )}
        </Row>
      );
    };
  if (join)
    return (
      <>
        <div className="panelHead">
          <div>
            <h2>{t("Transition")}</h2>
            {presetLabel(label(doc.shots[idx - 1]))} → {presetLabel(label(s))}
          </div>
          <Icon as={X} title="Close" onClick={() => setJoin(false)} />
        </div>
        <div className="scroll">
          <Fold name="Kind" open>
            <div className="choices">
              {transitions.map((k) => (
                <button
                  aria-pressed={s.join === k}
                  key={k}
                  onClick={() => patch({ join: k })}
                >
                  {t(k)}
                </button>
              ))}
            </div>
            {s.join !== "Cut" && (
              <Slider
                name="Duration"
                min={0.1}
                max={3}
                step={0.1}
                unit="s"
                value={s.seconds}
                set={(seconds) => patch({ seconds })}
              />
            )}
            <button
              className="line"
              onClick={() =>
                update({
                  shots: doc.shots.map((j) => ({
                    ...j,
                    join: s.join,
                    seconds: s.seconds,
                  })),
                })
              }
            >
              {t("Apply to all joins")}
            </button>
            <button className="primary" onClick={preview}>
              {t("Preview")}
            </button>
          </Fold>
        </div>
      </>
    );
  const length = total(doc.shots);
  return (
    <>
      <div className="panelHead">
        <div>
          <h2>
            {family(n)} <small>{t(dimension(n))}</small>
          </h2>
          {presetLabel(label(s))}
          {cn ? " · " : ", "}
          {t(customized ? "customized" : "as the preset")}
        </div>
        <Icon
          as={RotateCcw}
          title="Reset preset"
          disabled={!customized}
          onClick={reset}
        />
        <Icon as={BookmarkPlus} title="Save preset" onClick={save} />
        <Icon
          className="mobile"
          as={X}
          title="Close settings"
          onClick={close}
        />
      </div>
      <div className="scroll" key={label(s) + idx}>
        {sections[n].map(
          (str, i) =>
            str && (
              <Fold
                key={i}
                name={["Layout", "Motion", "Camera", "Look"][i]}
                open={i < 2}
              >
                {str
                  .split("|")
                  .filter((k) => visibleControl(s, k))
                  .map(field)}
              </Fold>
            ),
        )}
        <Fold name="Timing">
          {["Cycles", "Duration", "Stagger", "Hold", "Offset"]
            .filter(
              (k) =>
                r[k] &&
                !(k === "Hold" && n === "Juggle" && s.Mode === "Toss") &&
                !(n === "Track" && s.Track !== "Racetrack" && k === "Hold"),
            )
            .map(field)}
          <Row
            name={
              <>
                {resetDot("Trim", "from", "tail")}
                {t("Trim")}
              </>
            }
          >
            <button onClick={trim}>
              {s.from.toFixed(2)}–{(s.Duration - s.tail).toFixed(2)} {t("s")}
            </button>
          </Row>
        </Fold>
        <Fold name="Easing">
          {(changed("Ease") || changed("curve")) && (
            <span>
              {resetDot("Easing", "Ease", "curve")}
              {t("Easing")}
            </span>
          )}
          <Curve s={s} patch={patch} />
        </Fold>
        <Fold name="Distortion">
          {field("Distortion")}
          {s.Distortion !== "Off" &&
            [
              ...(n === "Wall" && s.Distortion === "Flare" ? ["Lane"] : []),
              "Polarity",
              "Amount",
              "Reach",
              "Smear",
              "Split",
              "With motion",
            ].map(field)}
        </Fold>
        <Fold name="Media" open>
          {field("Card aspect")}
          <MediaGrid
            items={s.media}
            onChange={(media) => patch({ media })}
            upload={(i) => upload("media", i)}
          />
        </Fold>
        <Fold name="Background">
          {field("Background")}
          {s.Background === "Media" ? (
            <button className="line" onClick={() => upload("bg")}>
              <Upload />
              {t("Choose image")}
            </button>
          ) : (
            <Color
              name="Color"
              dot={resetDot("Color")}
              value={s.Color}
              set={(Color) => patch({ Color })}
            />
          )}
          {s.Background === "Gradient" && (
            <>
              <Color
                dot={resetDot("End")}
                name="End"
                value={s.End}
                set={(End) => patch({ End })}
              />
              {field("Gradient angle")}
            </>
          )}
          {field("Grain")}
          {field("Opacity")}
        </Fold>
        <Fold name="Overlays">
          <div className="flex">
            <button className="line" onClick={() => upload("logo")}>
              <Image />
              {t("Logo")}
            </button>
            <button
              className="line"
              onClick={() =>
                update({
                  texts: [
                    ...doc.texts,
                    {
                      text: t("New season"),
                      font: "Inter Variable",
                      size: 90,
                      weight: 600,
                      color: "#ffffff",
                      x: 50,
                      y: 50,
                      start: 0,
                      end: length,
                      animation: "Rise",
                    },
                  ],
                })
              }
            >
              <Type />
              {t("Text")}
            </button>
          </div>
          {doc.texts.map((l, i) => {
            const edit = (p) => changeText(i, p);
            return (
              <div className="fields overlay" key={i}>
                <Row name={t("Text") + " " + (i + 1)}>
                  <Icon
                    as={X}
                    title="Delete text"
                    onClick={() =>
                      update({ texts: doc.texts.filter((_, j) => i !== j) })
                    }
                  />
                </Row>
                <textarea
                  value={l.text}
                  onChange={(e) => edit({ text: e.target.value })}
                />
                <Row name="Font">
                  <FontPicker value={l.font} set={(font) => edit({ font })} />
                </Row>
                <Color
                  name="Color"
                  value={l.color}
                  set={(color) => edit({ color })}
                />
                <Row name="Animation">
                  <Select
                    name="Animation"
                    items={["None", "Rise", "Fade", "Scale"]}
                    value={l.animation}
                    set={(animation) => edit({ animation })}
                  />
                </Row>
                {["size", "weight", "x", "y", "angle", "start", "end"].map(
                  (k, j) => (
                    <Slider
                      key={k}
                      name={
                        [
                          "Size",
                          "Weight",
                          "X",
                          "Y",
                          "Rotation",
                          "Start",
                          "End",
                        ][j]
                      }
                      min={[10, 100, 0, 0, -180, 0, l.start][j]}
                      max={
                        [
                          500,
                          900,
                          100,
                          100,
                          180,
                          l.end,
                          Math.max(l.end, length),
                        ][j]
                      }
                      value={l[k] || 0}
                      step={j > 4 ? 0.01 : j === 1 ? 100 : 1}
                      set={(v) => edit({ [k]: v })}
                    />
                  ),
                )}
              </div>
            );
          })}
          {doc.logo && (
            <>
              <Row name="Logo">
                <Icon
                  as={X}
                  title="Remove logo"
                  onClick={() => update({ logo: null })}
                />
              </Row>
              {["size", "x", "y", "opacity"].map((k, j) => (
                <Slider
                  key={k}
                  name={k}
                  max={[1080, 100, 100, 1][j]}
                  step={j === 3 ? 0.01 : 1}
                  value={doc.logo[k]}
                  set={(v) => update({ logo: { ...doc.logo, [k]: v } })}
                />
              ))}
            </>
          )}
          <small>
            {t("A logo sits above every shot. Each text has its own clip.")}
          </small>
        </Fold>
        <Fold name="Sound" open>
          {doc.sound ? (
            <>
              <Row name={<>{doc.sound.split(":").pop()}</>}>
                <Icon
                  as={X}
                  title="Remove sound"
                  onClick={() => update({ sound: null })}
                />
              </Row>
              <Slider
                name="Volume"
                max={1}
                step={0.01}
                value={doc.volume}
                set={(volume) => update({ volume })}
              />
              <Slider
                name="Start offset"
                max={doc.soundLen || 60}
                unit="s"
                step={0.01}
                value={doc.offset || 0}
                set={(offset) => update({ offset })}
              />
            </>
          ) : (
            <button className="line" onClick={() => upload("sound")}>
              <Music /> {t("Add sound")}
            </button>
          )}
        </Fold>
      </div>
    </>
  );
}

function FontPicker({ value, set }) {
  const { t } = useLocale();
  const [fonts, fill] = useState([]),
    [q, search] = useState(value),
    [open, toggle] = useState(false);
  React.useEffect(() => {
    catalog.then((list) => fill(Object.keys(list)));
  }, []);
  React.useEffect(() => search(value), [value]);
  const results = [...localFonts, ...fonts]
    .filter((f) => f.toLowerCase().includes(q.toLowerCase()))
    .slice(0, 70);
  return (
    <div className="font">
      <input
        aria-label={t("Font")}
        value={q}
        placeholder={t("Search fonts")}
        onChange={(e) => search(e.target.value)}
        onFocus={() => {
          search("");
          toggle(true);
        }}
        onBlur={() => {
          search(value);
          toggle(false);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && results.length) {
            set(results[0]);
            e.target.blur();
          }
        }}
      />
      {open && (
        <div className="popup scroll">
          {results.map((f) => (
            <button
              key={f}
              onMouseDown={(e) => {
                e.preventDefault();
                set(f);
                search(f);
                toggle(false);
                e.currentTarget.parentElement.previousElementSibling.blur();
              }}
            >
              {f}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
