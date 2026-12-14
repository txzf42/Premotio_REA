import Matter from "matter-js";
import { clamp } from "./model";

// 按固定时间步长记录刚体状态。拖动时间轴、倒回和逐帧导出复用同一条轨迹。
const cache = new Map();
export function randomGenerator(seed) {
  let x = seed >>> 0;
  return () => {
    x = (Math.imul(1664525, x) + 1013904223) >>> 0;
    return x / 4294967296;
  };
}
export function gravityCards(s, u, W, H, ratio, card) {
  const { Engine, Bodies, Body, Composite } = Matter;
  const count = s.Count,
    width = s["Card size"] * 0.707,
    heights = Array.from({ length: count }, (_, i) => width / ratio(i));
  const key = JSON.stringify([
    W,
    H,
    width,
    heights,
    s.Seed,
    s["Start tilt"],
    s.Gravity,
    s.Bounce,
    s.Friction,
    s.Spin,
    s["Drop every"],
    s.Rest,
  ]);
  let track = cache.get(key);
  if (!track) {
    const engine = Engine.create({
      positionIterations: 8,
      velocityIterations: 6,
      enableSleeping: true,
    });
    engine.gravity.y = s.Gravity * 1.45;
    const floor = Bodies.rectangle(0, H / 2 + 50, 3 * W, 100, {
      isStatic: true,
    });
    Composite.add(engine.world, [
      floor,
      ...[-1, 1].map((dir) =>
        Bodies.rectangle(dir * (W / 2 + 50), 0, 100, H * 6, { isStatic: true }),
      ),
    ]);
    const random = randomGenerator(s.Seed);
    const bodies = heights.map((h, i) => {
      const x = (random() - 0.5) * (W - width) * 0.97;
      const body = Bodies.rectangle(x, -H / 2 - h / 2 - 8, width, h, {
        angle: ((random() - 0.5) * s["Start tilt"] * Math.PI) / 90,
        restitution: s.Bounce,
        friction: s.Friction,
        frictionAir: 0.003,
      });
      Body.setAngularVelocity(body, (random() - 0.5) * 2 * s.Spin);
      return body;
    });
    const interval = s["Drop every"],
      release = (count - 1) * interval + 1.65 + s.Rest;
    track = {
      engine,
      bodies,
      floor,
      interval,
      added: 0,
      frames: [],
      release,
      total: release + Math.max(1.8, 2 / Math.sqrt(s.Gravity)),
    };
    if (cache.size >= 4) cache.delete(cache.keys().next().value);
    cache.set(key, track);
  }
  const frame = u * track.total * 60,
    base = Math.floor(frame);
  while (track.frames.length <= base + 1) {
    const t = track.frames.length / 60;
    while (track.added < count && track.added * track.interval <= t) {
      Composite.add(track.engine.world, track.bodies[track.added++]);
    }
    if (t >= track.release && track.floor) {
      Composite.remove(track.engine.world, track.floor);
      track.floor = null;
      for (const b of track.bodies) Matter.Sleeping.set(b, false);
    }
    track.frames.push(
      track.bodies
        .slice(0, track.added)
        .map((b) => [b.position.x, b.position.y, b.angle]),
    );
    Engine.update(track.engine, 1000 / 60);
  }
  track.frames[base].forEach((a, i) => {
    const b = track.frames[base + 1][i],
      [x, y, rz] = a.map((x, j) => x + (b[j] - x) * (frame - base));
    if (y < H / 2 + heights[i] + width)
      card(i, x, y, width, heights[i], {
        rz,
        alpha: clamp((1 - u) * 20) * clamp(u * 50),
      });
  });
}
