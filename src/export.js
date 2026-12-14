import {
  Output,
  BufferTarget,
  Mp4OutputFormat,
  WebMOutputFormat,
  CanvasSource,
  AudioBufferSource,
  canEncodeVideo,
} from "mediabunny";
import { total } from "./model";
import { prepare, draw, seekVideos, url } from "./renderer";
export async function encode(doc, size, format, progress, cancel) {
  const mp4 = format === "MP4",
    fps = doc.fps,
    duration = total(doc.shots),
    count = Math.ceil(duration * fps - 1e-6);
  const canvas = document.createElement("canvas"),
    scale = size / Math.min(doc.w, doc.h);
  const width = (canvas.width = 2 * Math.round((doc.w * scale) / 2)),
    height = (canvas.height = 2 * Math.round((doc.h * scale) / 2));
  if (Math.max(width, height) > 8192)
    throw Error("Canvas too large. Reduce the resolution or aspect ratio.");
  const codec = mp4 ? "avc" : "vp9",
    bitrate = Math.round(width * height * fps * 0.16);
  if (!(await canEncodeVideo(codec, { width, height, bitrate })))
    throw Error(
      "Unsupported codec or size. Try WebM or a lower resolution in Chrome.",
    );
  await prepare(doc);
  const target = new BufferTarget(),
    output = new Output({
      target,
      format: mp4 ? new Mp4OutputFormat() : new WebMOutputFormat(),
    });
  const video = new CanvasSource(canvas, {
    codec,
    bitrate,
    keyFrameInterval: 2,
  });
  output.addVideoTrack(video, { frameRate: fps });
  let audio, buffer;
  if (doc.sound) {
    const ac = new OfflineAudioContext(2, Math.ceil(48000 * duration), 48000);
    const clip = ac.createBufferSource(),
      gain = ac.createGain();
    clip.buffer = await ac.decodeAudioData(
      await (await fetch(url(doc.sound))).arrayBuffer(),
    );
    clip.loop = true;
    clip.connect(gain).connect(ac.destination);
    gain.gain.value = doc.volume;
    clip.start(0, doc.offset || 0);
    buffer = await ac.startRendering();
    audio = new AudioBufferSource({
      codec: mp4 ? "aac" : "opus",
      bitrate: 160000,
    });
    output.addAudioTrack(audio);
  }
  await output.start();
  try {
    if (audio) {
      await audio.add(buffer);
      audio.close();
    }
    // 按输出帧号采样，编码快慢不改变时间轴。
    for (let i = 0; i < count; i++) {
      if (cancel.current) {
        await output.cancel();
        return;
      }
      await seekVideos(doc, i / fps);
      draw(canvas, doc, i / fps);
      await video.add(i / fps, 1 / fps);
      if (i % 4 === 0) {
        progress((i + 1) / count);
        await new Promise((r) => setTimeout(r, 0));
      }
    }
    video.close();
    await output.finalize();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([target.buffer], { type: "video/" + format.toLowerCase() }),
    );
    a.download = doc.title + "." + format.toLowerCase();
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  } catch (e) {
    await output.cancel().catch(() => {});
    throw e;
  }
}
