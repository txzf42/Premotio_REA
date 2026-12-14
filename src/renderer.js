import { trail } from "./trails";
import { ring } from "./layouts";
import { motion } from "./motions";
import { loadFont } from "./fonts";
import * as T from "three";
import {
  clamp,
  mod,
  step,
  ease,
  locate,
  duration,
  total,
  samples,
} from "./model";
const pi = Math.PI,
  tau = 2 * pi,
  rad = pi / 180,
  { sin, cos, abs, floor, round } = Math;
const media = new Map();
export const urls = new Map();
export const url = (id) => urls.get(id) || id;
export function asset(id) {
  if (!id) return;
  if (!media.has(id)) {
    let video = id.startsWith("video:"),
      el = video ? document.createElement("video") : new Image();
    el.muted = true;
    el.loop = true;
    el.playsInline = true;
    el.src = url(id);
    const tex = video ? new T.VideoTexture(el) : new T.Texture(el);
    tex.anisotropy = 4;
    if (!video) el.onload = () => (tex.needsUpdate = true);
    media.set(id, { el, tex, video });
  }
  return media.get(id);
}
samples.forEach(asset);
export async function prepare(doc) {
  await Promise.all(doc.texts.map(loadFont));
  await Promise.all(
    [
      ...new Set(
        doc.shots
          .flatMap((s) => [...s.media, s.bg])
          .concat(doc.logo?.id)
          .filter(Boolean),
      ),
    ].map(async (id) => {
      let { el, video, tex } = asset(id);
      if (!video) {
        if (!el.complete || !el.naturalWidth) await el.decode();
        // 解码可能先于加载事件完成，首帧必须显式上传纹理。
        if (!tex.version) tex.needsUpdate = true;
        return;
      }
      if (el.error) throw Error("Video unavailable");
      if (el.readyState < 2 && !el.videoWidth)
        await new Promise((resolve, reject) => {
          el.addEventListener("loadeddata", resolve, { once: true });
          el.addEventListener("error", reject, { once: true });
        });
    }),
  );
}
export async function seekVideos(doc, t) {
  const [i, time] = locate(doc.shots, t);
  await Promise.all(
    [
      ...new Set(
        doc.shots
          .flatMap((s, j) => (Math.abs(i - j) < 2 ? [...s.media, s.bg] : []))
          .filter((id) => id?.startsWith("video:")),
      ),
    ].map((id) => {
      const { el } = asset(id);
      el.pause();
      const v = mod(time + doc.shots[i].from, el.duration);
      if (!el.seeking && Math.abs(el.currentTime - v) < 0.00001) return;
      return new Promise((resolve) => {
        el.addEventListener(
          "seeked",
          () => {
            asset(id).tex.needsUpdate = true;
            resolve();
          },
          { once: true },
        );
        el.currentTime = v;
      });
    }),
  );
}
// 按设计像素建模。所有平面先在局部坐标变形，再统一透视投影。
const vertexShader = `
uniform vec3 origin,angles,rig;
uniform vec2 size,viewport,shift;
uniform vec4 curl;
uniform float focal,magnify,layerBias,localRoll;
uniform vec2 bounds;
varying vec2 v;varying float light;
mat2 rot(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
void main(){
 v=uv;light=1.;
 vec3 p=vec3(position.xy*size,0.);
 if(curl.x==3.){
   // 书页从装订线起沿圆弧积分，翻面前后书脊位置不变。
   float t=v.x;
   float bend=curl.z*5.*sin(curl.y)-curl.w*3.*cos(curl.y);
   float angle=curl.y+bend*(.5-t*.5);
   float arc=bend*t*.5;
   float reach=size.x*t*(abs(arc)<.0001?1.:sin(arc)/arc);
   p.xz=vec2(cos(angle),sin(angle))*reach;
   light=1.-.12*(1.-t)*(1.+sin(curl.y));
 }
 if(curl.x==4.){
   vec2 axis=vec2(cos(curl.y),-sin(curl.y));
   float delta=dot(p.xy,axis);
   float angle=delta*curl.z/dot(abs(axis),size);
   p.xy+=axis*delta*(cos(.5*angle)-1.)*.3;
   p.z+=delta*sin(angle*.5)*.5;
   light=1.-curl.w*(1.-cos(angle));
 }
 if(curl.x==6.){
   float t=v.y-.5;
   float wave=t*4.+curl.y;
   p.z+=curl.z*size.y*(.11*sin(wave)+.07*(v.x-.5)*cos(wave*1.6));
   light=1.-curl.w*abs(cos(wave))*min(1.,curl.z);
 }
 if(curl.x==5.){
   float a=p.y/curl.y;
   p.y=sin(a)*curl.y;p.z=(cos(a)-1.)*curl.y;
 }
 if(curl.x==2.){
 float a=p.x/curl.y;
 // 胶片同样只保留圆筒的正面部分，避免小半径下发生自遮挡。
 if(curl.z>0.){
  float theta=clamp(a-angles.y,-curl.z,curl.z)+angles.y;
  v.x+=(theta-a)*curl.y/size.x;
  a=theta;
 }
 p.x=sin(a)*curl.y;p.z=(cos(a)-1.)*curl.y;
 }
 if(localRoll!=0.)p.xy=rot(localRoll)*p.xy;
 p.yz=rot(angles.x)*p.yz;p.xz=rot(angles.y)*p.xz;p.xy=rot(angles.z)*p.xy;
 p+=origin;
 if(curl.x==7.){
   // 在全局高度上连续扭转，斜面和相邻卡片共享同一个旋转轴。
   float turn=curl.y+curl.z*p.y;
   p.xz=rot(turn)*p.xz;
   light=1.-curl.w*(1.-abs(cos(turn)));
 }
 if(abs(curl.x)==1.){
 // 把平面裁在观察点的切线上，同步修正贴图坐标，曲面背侧不会折回正面。
 float raw=curl.x>0.?p.y:p.x;
 float y=clamp(raw,-bounds.x,bounds.x);
 if(curl.x>0.)v.y+=(y-raw)/size.y;else v.x+=(y-raw)/size.x;
 float a=max(0.,abs(y)-curl.z)/abs(curl.y);
 float q=sign(y)*(min(abs(y),curl.z)+sin(min(1.571,a))*abs(curl.y));
 p.z+=(cos(min(1.571,a))-1.)*curl.y;
 if(curl.x>0.)p.y=q;else p.x=q;
 p.xy*=bounds.y;
 light=1.-curl.w*(1.-cos(min(1.571,a)));
 }
 p.yz=rot(rig.x)*p.yz;p.xz=rot(rig.y)*p.xz;p.xy=rot(rig.z)*p.xy;
 float w=(focal-p.z)/focal;
 gl_Position=vec4((p.xy*magnify+w*shift)*vec2(2.,-2.)/viewport,w-.01-layerBias*w,w);
}`;
const fragmentShader = `
uniform sampler2D picture;
uniform vec2 size,fit,flip,pan,crop;uniform vec4 mask,reveal;uniform float feather;
uniform float radius,opacity,shade,reflecting,wire,grid,blur,cut;
uniform vec3 wireColor;
uniform vec4 trail;
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233))+trail.z)*43758.54);}
varying vec2 v; varying float light;
void main(){
 if(v.x<cut)discard;
 vec2 d=abs(v-.5)*size-size*.5+radius;
 float dist=length(max(d,0.))+min(max(d.x,d.y),0.)-radius;
 float aa=max(.01,fwidth(dist));
 float alpha=1.-smoothstep(-aa*.6,aa*.6,dist);
 vec2 shifted=v+pan;
 if(any(lessThan(shifted,vec2(0.)))||any(greaterThan(shifted,vec2(1.))))discard;
 vec2 uv=(shifted-.5)*fit*flip*vec2(1.,-1.)+.5+crop;
 // 拖尾的出生与消散在每张卡自己的纹理坐标内完成。
 float power=trail.y;
 if(trail.x==1.)uv.x+=.10*power*sin(v.y*11.+power*6.+trail.z);
 if(trail.x==2. || trail.x==6.){
   vec2 cell=floor(v*(trail.x==2.?10.:125.));
   float noise=hash(cell);
   alpha*=smoothstep(power-.07,power+.01,noise);
   uv+=(vec2(noise,hash(cell.yx))-.5)*power*.52;
 }
 if(trail.x==5.)uv.y+=.075*power*sin(v.x*5.+power*5.);
 if(trail.x>0.&&(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.)))))discard;
 vec4 c=texture2D(picture,uv);
 if(trail.x==1.){vec2 dx=vec2(.036*power,0.);c.r=texture2D(picture,uv+dx).r;c.b=texture2D(picture,uv-dx).b;}
 if(trail.x==5.)c.rgb+=.65*power*exp(-60.*pow(abs(v.x+.4*v.y-1.4*power),2.));
 if(reveal.x==0.&&dot(mask.xy,mask.xy)>0.){
  vec2 plane=mask.xy*size;
  float edge=mask.z-.5-dot(v-.5,plane)/(abs(plane.x)+abs(plane.y));
  float aa=max(fwidth(edge),feather);
  alpha*=smoothstep(-aa*.5,aa*.5,edge);
  c.rgb+=mask.w*.7*exp(-abs(edge)*140.);
 }
 // 遮罩在卡片局部坐标中计算，切换画幅不改变分块数量和展开方向。
 if(reveal.x>0.){
   float f=reveal.y;
   vec2 pos=abs(v-.5)*2.;
   bool vertical=abs(mask.y)>.5;
   float distanceToEdge=0.;
   if(reveal.x==1.)distanceToEdge=f-max(pos.x,pos.y);
   if(reveal.x==2.)distanceToEdge=f-(vertical?pos.y:pos.x);
   if(reveal.x==3.)distanceToEdge=(vertical?pos.y:pos.x)+f-1.;
   if(reveal.x>=4.){
     float parts=reveal.z;
     vec2 index=floor(v*parts)/max(1.,parts-1.);
     vec2 cell=abs(fract(v*parts)-.5)*2.;
     float delay=reveal.x==4.?(vertical?index.y:index.x):(index.x+index.y)*.5;
     if(mask.x+mask.y<0.)delay=1.-delay;
     float progress=clamp((f-delay*reveal.w)/max(.001,1.-reveal.w),0.,1.);
     distanceToEdge=progress-(reveal.x==4.?(vertical?cell.y:cell.x):max(cell.x,cell.y));
   }
   float aa=max(.0001,fwidth(distanceToEdge));
   alpha*=smoothstep(-aa*.5,aa*.5,distanceToEdge);
 }
 if(blur>0.){vec2 z=blur/size; c=(c+texture2D(picture,uv+z)+texture2D(picture,uv-z)+texture2D(picture,uv+vec2(-z.x,z.y))+texture2D(picture,uv+vec2(z.x,-z.y)))*.2;}
 if(wire>0.){vec2 b=abs(fract(v*grid-.5)-.5)/max(fwidth(v*grid),vec2(.0001));float line=1.-smoothstep(.25,1.,min(b.x,b.y));c.rgb=mix(c.rgb,wireColor,line*wire);c.a=max(c.a,line*wire);}
 if(wire<0.){
  vec2 lines=vec2(v.x*grid,v.y);
  vec2 edge=abs(fract(lines-.5)-.5)/max(fwidth(lines),vec2(.0001));
  float line=1.-smoothstep(.15,.95,min(edge.x,edge.y));
  c=vec4(wireColor,line*(-wire));
 }
 if(c.a*alpha*opacity<.001)discard;
 gl_FragColor=vec4(c.rgb*light*shade,c.a*alpha*opacity*(reflecting>0.?1.-smoothstep(0.,.76,v.y):1.));
}`;
const renderer = new T.WebGLRenderer({
  alpha: true,
  antialias: true,
  preserveDrawingBuffer: true,
});
const scene = new T.Scene(),
  cam = new T.Camera(),
  pool = [];
const plane = new T.PlaneGeometry(),
  curved = new T.PlaneGeometry(1, 1, 48, 1),
  fabric = new T.PlaneGeometry(1, 1, 32, 32),
  rollY = new T.PlaneGeometry(1, 1, 1, 180),
  rollX = new T.PlaneGeometry(1, 1, 180, 1);
let used = 0;
function mesh() {
  if (!pool[used]) {
    const uniforms = Object.fromEntries(
      "origin angles rig size viewport shift curl focal bounds picture fit flip radius opacity shade reflecting wire grid wireColor blur cut magnify mask feather pan reveal crop layerBias trail localRoll"
        .split(" ")
        .map((k) => [k, { value: 0 }]),
    );
    const obj = new T.Mesh(
      plane,
      new T.ShaderMaterial({
        uniforms,
        vertexShader,
        fragmentShader,
        transparent: true,
        side: T.DoubleSide,
        depthWrite: false,
        depthTest: false,
        forceSinglePass: true,
      }),
    );
    obj.frustumCulled = false;
    obj.renderOrder = used;
    scene.add(obj);
    pool.push(obj);
  }
  return pool[used++];
}
const target = new T.WebGLRenderTarget(1, 1, {
  samples: 4,
  depthBuffer: true,
});
const post = new T.Scene();
const uniforms = Object.fromEntries(
  "frame strength reach split smear kind grain fade aspect lane"
    .split(" ")
    .map((k) => [k, { value: 0 }]),
);
post.add(
  new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms,
      vertexShader: `varying vec2 v;void main(){v=uv;gl_Position=vec4(position,1.);}`,
      fragmentShader: `
varying vec2 v;uniform sampler2D frame;uniform float strength,reach,split,smear,kind,grain,fade,lane;uniform vec2 aspect;
void main(){
 vec2 r=v-.5; float k=strength*pow(length(r)*1.414,1.+reach);
 vec2 p=v-r*k*.18;
 if(kind==3.){
  vec2 metric=r*aspect;
  float falloff=max(0.,1.-dot(metric,metric)*1.45*.9/max(.1,reach));
  p=v-r*strength*.30*falloff;
 }
 if(kind==1.){
   // 边缘拉伸只影响与通道垂直的坐标，中心的平直部分保持清晰。
   float x=lane==0.?r.x:r.y;
   k=smoothstep(max(0.,1.-reach*.5),1.,2.*abs(x))*strength;
   float m=k>=0.?1./(1.+k):1.-k;
   p=.5+r*(lane==0.?vec2(1.,m):vec2(m,1.));
 }
 if(kind==2.){
   k=smoothstep(1.-reach*.5,1.-reach*.12,max(abs(r.x),abs(r.y))*2.)*strength;
   p=v;
 }
 vec4 c=texture2D(frame,p);
 if(kind==3.){
  vec2 d=(v-p)*.002*split;
  vec2 t=(v-p)*.0018*smear;
  c=(c*2.+texture2D(frame,p+t)+texture2D(frame,p-t))*.25;
  c.r=mix(c.r,texture2D(frame,p+d).r,.65);
  c.b=mix(c.b,texture2D(frame,p-d).b,.65);
 }
 if(kind==2.){
   vec4 sum=vec4(0.);vec3 weights=vec3(0.);
   for(int i=0;i<=12;i++){
     float t=float(i)/6.-1.;
     vec3 weight=max(vec3(0.),vec3(1.)+vec3(1.,0.,-1.)*t*split*.036);
     vec4 tap=texture2D(frame,v-r*k*t*smear*.00136);
     sum+=tap*vec4(weight,1.);weights+=weight;
   }
   c=sum/vec4(weights,13.);
 }
 if(kind==1.){
 vec2 d=r*k*split*.00035;
 vec2 blurDir=r*abs(k)*smear*.00055;
 for(int i=1;i<=5;i++){
   vec2 off=blurDir*float(i)/5.;
   c+=texture2D(frame,p-off)+texture2D(frame,p+off);
 }
 c/=11.;
 c.r=mix(c.r,texture2D(frame,p+d).r,.6);c.b=mix(c.b,texture2D(frame,p-d).b,.6);
 }
 c.rgb+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.545)-.5)*grain*.32*c.a;
 c*=1.-smoothstep(.5,1.,max(abs(r.x),abs(r.y))*2.)*fade;
 gl_FragColor=c;
}`,
    }),
  ),
);
const color = (hex) =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
// 圆柱上的最远可见点是投影坐标的一阶导数为零的位置。
function rollLimits(flat, r, d, away, extent) {
  let angle = away
    ? Math.acos(r / Math.hypot(d + r, flat)) - Math.atan2(flat, d + r)
    : Math.acos(1 - Math.min(1, (0.7 * d) / r));
  if (!away) {
    // 外卷时只画到画幅内侧，避免近裁面放大和卡片正面过小。
    let lo = 0,
      hi = angle;
    for (let j = 0; j < 16; j++) {
      const a = (lo + hi) * 0.5;
      if (((flat + r * sin(a)) * d) / (d - r * (1 - cos(a))) > extent * 0.49)
        hi = a;
      else lo = a;
    }
    angle = lo;
  }
  const m = d / (d + (away ? 1 : -1) * r * (1 - cos(angle)));
  return {
    arc: flat + r * angle,
    projected: (flat + r * sin(angle)) * m,
    magnification: Math.max(1, m),
  };
}
function render(s, t, w, h, playing, aspect) {
  const W = 1080 * Math.max(1, aspect),
    H = 1080 * Math.max(1, 1 / aspect),
    list = s.media.length ? s.media : samples,
    n = s.Count || list.length;
  const ar =
    s["Card aspect"] === "Natural"
      ? 0
      : s["Card aspect"].split(":").reduce((a, b) => a / b);
  const ratio = (i) => {
    let e = asset(list[mod(i, list.length)]).el;
    return (
      ar ||
      (e.videoWidth || e.naturalWidth) / (e.videoHeight || e.naturalHeight) ||
      0.707
    );
  };
  const C = s["Card size"],
    G = s.Gap,
    D = s.Direction,
    sign = D === "Reverse" ? -1 : 1;
  const u = mod(((t + s.Offset) / s.Duration) * s.Cycles),
    a = u * tau;
  const px = ((s["Shift X"] || 0) * W) / 100,
    py = ((s["Shift Y"] || 0) * H) / 100;
  let focal =
      ((s.Distance || s["Camera distance"] || 1000) * 100) /
      (s.Perspective || 100),
    rig = [0, 0, 0],
    magnify = 1,
    speed = 1;
  if (
    s.Motion === "Stepped" ||
    [
      "Deck",
      "Filmstrip",
      "Carousel",
      "Roll",
      "Coverflow",
      "Wall",
      "Stack",
      "Flip",
      "Snap",
      "Wipe",
    ].includes(s.name)
  ) {
    const x = u * n;
    const velocity = Math.abs(step(x + 0.005, s) - step(x - 0.005, s)) * 100;
    speed =
      s.name === "Wall"
        ? clamp((velocity * (1 - s.Hold)) / 4)
        : clamp(velocity * 0.5);
  }
  used = 0;
  function card(i, x, y, width, height, o = {}) {
    if (width < 0.01 || height < 0.01) return;
    const { tex, el, video } = asset(list[mod(i, list.length)]);
    if (video) {
      if (el.readyState < 2 && !el.videoWidth) return;
      if (playing === true) {
        if (el.paused) el.play().catch(() => {});
        if (Math.abs(el.currentTime - mod(t, el.duration)) > 0.16)
          el.currentTime = mod(t, el.duration);
      } else if (playing !== "thumbnail") el.pause();
    } else if (!el.naturalWidth) return;
    let m = mesh();
    m.visible = true;
    // 交叉的叶片和曲面逐像素判断前后关系，透明遮罩仍使用画家顺序。
    m.material.depthWrite = m.material.depthTest = !!o.depth;
    m.geometry =
      o.curl?.[0] === 5
        ? rollY
        : o.curl?.[0] === 4 || o.curl?.[0] >= 6
          ? fabric
          : o.bounds
            ? o.curl[0] > 0
              ? rollY
              : rollX
            : o.curl
              ? curved
              : plane;
    let r =
      (((el.videoWidth || el.naturalWidth) /
        (el.videoHeight || el.naturalHeight)) *
        height) /
      width;
    const values = {
      // 同面叶片用稳定编号破除深度相等，防止循环边界闪动。
      layerBias: o.depth ? mod(i, 64) * 0.000001 : 0,
      localRoll: o.roll || 0,
      trail: o.trail || [0, 0, 0, 0],
      origin: [x, y, o.z || 0],
      angles: [o.rx || 0, o.ry || 0, o.rz || 0],
      rig,
      size: [width, height],
      viewport: [W, H],
      shift: [px, py],
      curl: o.curl || [0, 0, 0, 0],
      focal,
      bounds: o.bounds || [0, 1],
      picture: tex,
      fit: [Math.min(1, 1 / r) / (o.zoom || 1), Math.min(1, r) / (o.zoom || 1)],
      reveal: o.reveal || [0, 0, 0, 0],
      mask: o.mask || [0, 0, 0, 0],
      feather: o.feather || 0,
      magnify,
      flip: [o.mx ? -1 : 1, o.my ? -1 : 1],
      radius: Math.min(
        s.name === "Globe"
          ? s["Corner radius"] * 0.01 * width
          : s["Corner radius"],
        width / 2,
        height / 2,
      ),
      opacity: o.alpha ?? 1,
      shade: o.light ?? 1,
      reflecting: o.reflect ? 1 : 0,
      wire: o.wire ?? (s.Wireframe || 0),
      grid: s["Wire grid"] || 4,
      wireColor: color(i % 2 ? s["Wire colour"] : s["Accent colour"]),
      blur: o.blur || 0,
      cut: o.cut || 0,
      pan: o.pan || [0, 0],
      crop: o.crop || [0, 0],
    };
    for (const k in values) m.material.uniforms[k].value = values[k];
  }
  const progress = (x) =>
    s.Motion === "Stepped"
      ? step(x, s)
      : s.Ease === "none"
        ? x
        : floor(x) + ease(mod(x), s);
  switch (s.name) {
    default:
      motion(s, {
        phase: mod((t + s.Offset) / s.Duration),
        W,
        H,
        u,
        n,
        ratio,
        card,
        sign,
        view: (distance, rotation = [0, 0, 0], zoom = 1) => {
          focal = distance;
          rig = rotation;
          magnify = zoom;
        },
      });
      break;
    case "Grid": {
      const route = s.route.length ? s.route : [24],
        len = route.length,
        q = u * len,
        j = floor(q),
        leg = clamp((mod(q) - s.Hold) / (1 - s.Hold)),
        f = ease(leg, s),
        b = sin(pi * leg) ** 2;
      const r1 = route[j],
        r2 = route[(j + 1) % len];
      // 根据实际路径速度驱动镜头弯曲，停靠期间保持平直。
      const velocity = abs(step(q + 0.001, s) - step(q - 0.001, s)) / 0.002;
      speed = clamp((velocity / 4) ** 0.8);
      let cx = (r1 % 7) + ((r2 % 7) - (r1 % 7)) * f,
        cy = floor(r1 / 7) + (floor(r2 / 7) - floor(r1 / 7)) * f;
      const drift = s["Steady drift"];
      if (drift === "Up-left") {
        cx = (route[0] % 7) + 7 * u;
        cy = floor(route[0] / 7) + 7 * u;
      }
      cx += ({ Left: -1, Right: 1 }[drift] || 0) * sin(a);
      cy += ({ Up: -1, Down: 1 }[drift] || 0) * sin(a);
      const zoom = Math.max(0.15, 1 - b * s["Pull back"] * 0.01),
        g = G * (1 + (b * s["Breathing gaps"]) / 100),
        ch = C / ratio(0),
        dx = (C + g) * zoom,
        dy = (ch + g) * zoom;
      for (
        let y = Math.round(cy) - Math.ceil(H / 2 / dy);
        y <= Math.round(cy) + Math.ceil(H / 2 / dy);
        y++
      )
        for (
          let x = Math.round(cx) - Math.ceil(W / 2 / dx);
          x <= Math.round(cx) + Math.ceil(W / 2 / dx);
          x++
        ) {
          let k = mod(y, 7) * 7 + mod(x, 7),
            i = route.indexOf(k);
          if (i < 0)
            i =
              s.layoutMap?.[k] ??
              [
                6, 7, 8, 0, 2, 3, 4, 5, 1, 6, 1, 7, 8, 0, 2, 3, 5, 8, 6, 1, 4,
                7, 0, 1, 4, 3, 2, 5, 6, 8, 2, 7, 0, 4, 8, 0, 1, 5, 4, 3, 5, 7,
                2, 3, 6, 7, 8, 0, 1,
              ][k] % list.length;
          let cw = C,
            hh = ch;
          if (s["Media fit"] === "Fit") {
            cw = Math.min(C, ch * ratio(i));
            hh = cw / ratio(i);
          }
          card(i, (x - cx) * dx, (y - cy) * dy, cw * zoom, hh * zoom);
        }
      break;
    }
    case "Marquee": {
      const vert = s.Axis === "Vertical",
        lanes = s.Lanes,
        // 跑马灯的卡片、间距及弯曲量都以画布宽度为基准。
        scale = W / 1080,
        g = G * 2.16 * scale,
        height = 4.59 * s["Plane size"] * scale,
        width = height * ratio(0);
      const dx = (vert ? height : width) + g,
        dy = (vert ? width : height) + g;
      rig = [0, 0, s.Angle * rad];
      for (let l = 0; l < lanes; l++) {
        const position = u - (l * s.Stagger) / n,
          fraction = mod(position),
          eased = ease(fraction, s),
          // 指数曲线的两端需回到精确的零和一，避免循环时像素抖动。
          ramp =
            s.Ease === "expo.inOut"
              ? clamp(Math.min(fraction, 1 - fraction) * 3)
              : 1,
          continuous = fraction < 0.5 ? ramp * eased : 1 - ramp * (1 - eased),
          q = position * n * s["Lane speed"][l],
          move =
            (s.Motion === "Continuous"
              ? // 错峰按卡片步数偏移。跨越周期时继续上一轮的轨迹。
                (floor(position) + continuous) * n * s["Lane speed"][l]
              : progress(q)) *
              sign *
              (s.Alternate && l % 2 ? -1 : 1) +
            (s.Offsets[l] / 100) * (vert || s.laneLayout ? -1 : 1);
        const count = Math.ceil((W + H) / dx / 2) + 1;
        for (let j = round(-move) - count; j <= round(-move) + count; j++) {
          const z = (j + move) * dx,
            bow =
              s["Lane bow"] *
              scale *
              (1 - (s["Bow breathing"] * (1 - cos(a))) / 2),
            side = l % 2 === 0 ? -1 : 1,
            v =
              (l - (lanes - 1) / 2) * dy +
              side * bow * (1 - ((2 * z) / W) ** 2);
          const slot = mod(j, n),
            remaining = n % list.length;
          const i = s.laneLayout
            ? slot +
              (n > list.length && slot >= n - remaining
                ? floor((list.length - remaining) / 2)
                : 0) +
              l * Math.ceil(list.length / lanes)
            : lanes === 2
              ? l === 1 && mod(j + 1, n) === 0
                ? 1
                : mod(j + 1, n) + 4 * l
              : lanes === 6
                ? (mod(j, n) % 6) + 2 * l
                : mod(j, n) + 3 * l;
          card(i, vert ? v : z, vert ? z : v, width, height, {
            rz:
              (s["Cards upright"] ? -s.Angle : 0) * rad +
              Math.atan((-side * 8 * bow * z) / (W * W)) +
              (s.Seed === 4 && s.laneLayout && lanes === 1
                ? [-13.2, 6.8, 14.7, 15.1, 14.1, 8.3, 10.7, -1.1][i % 8] / 16
                : sin((i + l * 9) * s.Seed * 131)) *
                s["Card tilt"] *
                rad,
          });
        }
      }
      break;
    }
    case "Trail": {
      if (
        (s.presetId && s.presetId !== "Trail 01") ||
        ["Wander", "Eight", "Bow"].includes(s.Path) ||
        (s.Mode === "Ring" && s["Focus reach"]) ||
        !["None", "Grayscale", "Sepia", "Invert"].includes(s.Effect)
      ) {
        trail(s, {
          W,
          H,
          u,
          n,
          ratio,
          sign,
          card,
          view: (distance, rotation) => {
            focal = distance;
            rig = rotation;
          },
        });
        break;
      }

      rig = [0, 0, s["Path tilt"] * rad];
      const ring = s.Mode === "Ring",
        q = ease(u, s) * n,
        life = s["Time on screen"] * n;
      for (let j = 0; j < n; j++) {
        const i = mod(floor(q) + 1 + j, n),
          age = mod(q - i, n),
          f = age / life;
        if (!ring && f >= 1) continue;
        const angle = (i / n + (ring ? u : 0)) * tau * sign;
        let x = cos(angle),
          y = -sin(angle);
        if (s.Path === "Figure eight") y = -sin(2 * angle);
        if (s.Path === "Heart") {
          x = sin(angle) ** 3;
          y =
            -(
              13 * cos(angle) -
              5 * cos(angle * 2) -
              2 * cos(angle * 3) -
              cos(angle * 4)
            ) / 17;
        }
        if (s.Path === "Wave") {
          x = mod(angle / tau) * 2 - 1;
          y = sin(angle * 2);
        }
        let pop = ring
          ? 1
          : 1 - (1 - s["Pop from"]) * (1 - clamp(age / 0.82)) ** 3;
        const remaining = clamp((1 - f) / 0.265);
        const size = C * pop * (ring ? 1 : 1 - 0.1 * (1 - remaining) ** 1.4);
        card(
          i,
          (x * W * 0.993 * s["Path width"]) / 200,
          (y * H * 0.996 * s["Path height"]) / 200 +
            (ring ? 0 : s["Fall away"] * f ** 3),
          size,
          size / ratio(i),
          {
            rz: s["Card rotation"] === "Tangent" ? pi / 2 - angle : 0,
            alpha: ring ? 1 : (1 - (1 - remaining) ** 1.6) * clamp(age / 0.48),
            blur: s["Birth blur"] * (1 - clamp(age)),
          },
        );
      }
      break;
    }
    case "Tunnel": {
      let q = ease(u, s) * s["Cells per loop"] * sign;
      const L = s["Cell depth"],
        k = s["Slab size"];
      for (let j = s.Depth + 1; j >= -1; j--) {
        const cell = mod(j + floor(q), s["Cells per loop"]),
          depth = (j - mod(q)) * L + 350;
        const i = mod(cell + s.Seed, s["Cells per loop"]) * 4;
        rig = [0, 0, (j - mod(q)) * s["Twist per cell"] * rad];
        if (s.presetId && s.presetId !== "Tunnel 01") {
          const d = (j - mod(q) + 1.5) * L,
            z = focal - d;
          if (d < -L / 2) continue;
          // 线框延伸到整段隧道，海报仅占据每个单元中间的部分。
          for (const wire of [true, false]) {
            const scale = wire ? 1 : k;
            const alpha =
              (1 - clamp((d - 2 * L) / (s.Depth * L)) * s["Depth fade"]) *
              (wire
                ? 1
                : clamp((d / L - 1.5) / 0.12) * clamp((4.7 - d / L) * s.Slabs));
            if (!alpha || (wire && !s.Wireframe)) continue;
            const options = { z, alpha, wire: wire ? -s.Wireframe : 0 };
            card(i, -s.Width / 2, 0, L * scale, s.Height * scale, {
              ...options,
              ry: pi / 2,
              mx: true,
            });
            card(i + 1, s.Width / 2, 0, L * scale, s.Height * scale, {
              ...options,
              ry: -pi / 2,
              mx: true,
            });
            card(i + 3, 0, -s.Height / 2, s.Width * scale, L * scale, {
              ...options,
              rx: pi / 2,
              my: true,
            });
            card(i + 2, 0, s.Height / 2, s.Width * scale, L * scale, {
              ...options,
              rx: -pi / 2,
              my: true,
            });
          }
          continue;
        }
        const z = -depth,
          alpha =
            (1 - clamp((j - mod(q)) / s.Depth) * s["Depth fade"]) * s.Slabs;
        card(i, -s.Width / 2, 0, L * k, s.Height * k, {
          z,
          ry: pi / 2,
          alpha,
          mx: true,
        });
        card(i + 1, s.Width / 2, 0, L * k, s.Height * k, {
          z,
          ry: -pi / 2,
          alpha,
          mx: true,
        });
        card(i + 3, 0, -s.Height / 2, s.Width * k, L * k, {
          z,
          rx: pi / 2,
          alpha,
          my: true,
        });
        card(i + 2, 0, s.Height / 2, s.Width * k, L * k, {
          z,
          rx: -pi / 2,
          alpha,
          my: true,
        });
      }
      break;
    }
    case "Roll": {
      const vertical = s["Lane runs"] === "Vertical",
        extent = vertical ? H : W,
        across = vertical ? W : H,
        q = step(u * n, s) * sign * (vertical ? 1 : -1),
        half = (extent * s.Flat) / 200,
        away = s.Curl === "Away",
        R = s["Drum radius"],
        flat =
          s.presetId === "Roll 04"
            ? half +
              (extent / 2 - half) *
                s["Bend with speed"] *
                0.01 *
                (1 - abs(sin(pi * q)))
            : half * (1 - 0.01 * s["Bend with speed"] * abs(sin(pi * q)));
      // 按最大伸展状态固定缩放，避免变速时整个卷轴忽大忽小。
      const roll = rollLimits(half, R, focal, away, extent);
      const limit =
        flat === half ? roll : rollLimits(flat, R, focal, away, extent);
      // 原始比例素材按各自的实际长度排布，移动距离取整条纸带的弧长。
      const heights = Array.from({ length: n }, (_, i) =>
        vertical ? C / ratio(-i) : C,
      );
      const spans = heights.map((h, i) => (vertical ? h : C * ratio(-i)));
      const breadth = vertical ? C : Math.max(...heights);
      const scale =
        s.presetId === "Roll 04"
          ? Math.min(1, (across * 0.98) / breadth)
          : Math.min(
              1,
              (extent * 0.49) / roll.projected,
              (across * 0.98) / (breadth * roll.magnification),
            );
      const period = spans.reduce((sum, v) => sum + v + G, 0);
      const start = -spans[0] / 2 - (q * period) / n;
      let edge = start + floor((-limit.arc - start) / period) * period;
      for (let i = 0; edge < limit.arc; i = mod(i + 1, n)) {
        const ch = heights[i],
          span = spans[i],
          center = edge + span / 2;
        edge += span + G;
        if (edge - G <= -limit.arc) continue;
        card(
          vertical ? -i : i,
          vertical ? 0 : center,
          vertical ? center : 0,
          vertical ? C : span,
          ch,
          {
            curl: [vertical ? 1 : -1, away ? R : -R, flat, s.Shade],
            bounds: [limit.arc, scale],
          },
        );
      }
      break;
    }
    case "Film": {
      const height = s["Frame height"],
        cw = ratio(0) * height,
        R = s["Drum radius"],
        q = progress(u * n) * sign;
      rig = [-s.Elevation * rad, 0, 0];
      const tangent = Math.acos(R / (R + focal * cos(rig[0])));
      const count = Math.ceil((R * tangent + cw / 2) / (cw + G));
      for (let j = count; j >= 0; j--)
        for (const dir of j ? [1, -1] : [1]) {
          let i = round(q) + dir * j,
            a = ((q - i) * (cw + G)) / R;
          if (abs(a) >= tangent + cw / (2 * R)) continue;
          let x = R * sin(a),
            z = R * (cos(a) - 1),
            o = { z, ry: -a, light: 1 - s.Shade * (1 - cos(a)) };
          card(-i, x, 0, cw, height, { ...o, curl: [2, R, tangent, 0] });
          if (s.Reflection)
            card(-i, x, height + 2 * s["Floor gap"], cw, height, {
              ...o,
              my: true,
              curl: [2, R, tangent, 0],
              alpha: s.Reflection / 100,
              reflect: true,
            });
        }
      break;
    }
    case "Filmstrip": {
      const q = step(u * n, s),
        pos = floor(q),
        f = mod(q),
        y = H * (s["Row height"] / 100 - 0.5),
        fit = s["Image fit"] === "Fit",
        // 缩略条靠近边缘时为它留出空间，主画面仍按素材比例缩放。
        reserve =
          fit && abs(y) > H * 0.22
            ? Math.min(
                H * 0.5,
                H / 2 -
                  abs(y) +
                  (540 * s["Thumbnail size"] * s["Focus size"]) / 10000 +
                  H * 0.02,
              )
            : 0;
      for (let j = 0; j <= 1; j++) {
        let i = mod((pos + j) * sign, n),
          ww = fit
            ? Math.min(W, (H - reserve) * ratio(i))
            : Math.max(W, H * ratio(i)),
          hh = ww / ratio(i);
        if (j === 0 || f > 0)
          card(
            i,
            s.Transition === "Slide" ? (j - f) * W * sign : 0,
            (-Math.sign(y) * reserve) / 2,
            ww,
            hh,
            { cut: s.Transition === "Wipe" && j ? 1 - f : 0 },
          );
      }
      // 焦点在两张缩略图之间转移时保持整行居中，宽高同步变化。
      const row = Array.from({ length: n }, (_, j) => {
        const i = mod(j * sign, n),
          weight = j === pos % n ? 1 - f : j === (pos + 1) % n ? f : 0,
          height =
            ((1080 * s["Thumbnail size"]) / 100) *
            (1 + (s["Focus size"] / 100 - 1) * weight);
        return { i, height, width: height * ratio(i) };
      });
      let x =
        -(row.reduce((sum, item) => sum + item.width, 0) + G * (n - 1)) / 2;
      for (const { i, width, height } of row) {
        card(i, x + width / 2, y, width, height);
        x += width + G;
      }
      break;
    }
    case "Deck": {
      const vertical = ["Up", "Down"].includes(D),
        dir = ["Down", "Right"].includes(D) ? 1 : -1;
      const q = step(u * n, s),
        modern = s.presetId && s.presetId !== "Deck 01",
        d = ((vertical ? H : W) * s.Spacing) / 100;
      if (modern) {
        focal = s["Camera distance"];
        magnify = 100000 / (s.Perspective * focal);
      }
      // 同一张卡翻过侧面后露出背图，中央卡片在落位时略微放大。
      for (let j = floor(q) - 4; j <= floor(q) + 5; j++) {
        let k = mod(j, n),
          dv = (q - j) * dir,
          v = dv * d,
          f = clamp(1 - abs(dv)),
          flip = s.Flip === "Vertical";
        if (modern && s["Solo card"] && abs(dv) >= 1) continue;
        const angle = -dv * (modern ? 100 : 110) * rad,
          side =
            cos(angle) + (flip === vertical ? (v * sin(angle)) / focal : 0) < 0;
        const size = C * (1 + (s["Focus scale"] - 1) * f);
        const front = k === 0 ? 0 : mod(3 - 2 * k, list.length),
          back = k === 0 ? 1 : mod(4 - 2 * k, list.length);
        const i = modern
          ? mod(-j * dir, n) * (s["Two-sided"] ? 2 : 1) +
            (s["Two-sided"] && side ? 1 : 0)
          : s["Solo card"]
            ? 0
            : s["Two-sided"]
              ? side
                ? back
                : front
              : k;
        card(i, vertical ? 0 : v, vertical ? v : 0, size, size / ratio(i), {
          rx: flip ? angle : 0,
          ry: flip ? 0 : modern ? angle : -angle,
          rz: s["Focus tilt"] * rad * f * (modern ? -1 : 1),
          my: flip && side,
          mx: !flip && side,
        });
      }
      break;
    }
    case "Ring": {
      if (
        s.presetId &&
        !["Ring 01", "Ring 02", "Ring 04"].includes(s.presetId)
      ) {
        ring(s, {
          u,
          n,
          sign,
          ratio,
          card,
          view: (d, r, m) => {
            focal = d;
            rig = r;
            magnify = m;
          },
        });
        break;
      }
      const vertical = s.Axis === "Vertical",
        q = progress(u * n),
        R = s.Radius;
      if (!vertical) {
        focal = Math.max(1, s["Camera distance"]);
        magnify = 100000 / s.Perspective / focal;
        rig = [-s["Rotate X"] * rad, s["Rotate Y"] * rad, s["Rotate Z"] * rad];
        const planes = Array.from({ length: n }, (_, i) => {
          const theta = (((q - i) * tau) / n) * sign;
          const x = R * sin(theta),
            z = R * cos(theta);
          return {
            i,
            theta,
            x,
            z,
            depth: x * sin(rig[1]) + z * cos(rig[1]) * cos(rig[0]),
          };
        }).sort((a, b) => a.depth - b.depth);
        for (const { i, theta, x, z, depth } of planes) {
          if (!s["Back faces"] && depth < 0) continue;
          const idx = s["Solo card"] ? 0 : i;
          card(idx, x, 0, C, C / ratio(idx), {
            z,
            ry: -theta,
            mx: !!s["Mirror media"],
            alpha: clamp(1 - s["Depth fade"] * (1 - depth / R) * 0.5),
            curl: s.Surface === "Cylinder" ? [2, R, 0, 0] : null,
          });
        }
        break;
      }
      focal = (1000 * 100) / s.Perspective;
      rig = [
        (s["Rotate X"] + 180) * rad,
        s["Rotate Y"] * rad,
        (s["Rotate Z"] + 180) * rad,
      ];
      // 从相机视角按深度从远到近绘制，旋转相机后仍保持遮挡关系。
      const all = Array.from({ length: n }, (_, i) => {
        const a = ((i - q) * tau) / n,
          z =
            -cos(a) * cos(rig[0]) * cos(rig[1]) +
            sign *
              sin(a) *
              (vertical ? sin(rig[0]) * cos(rig[1]) : sin(rig[1]));
        return { i, a, z };
      }).sort((a, b) => a.z - b.z);
      for (let { i, a } of all) {
        let c = cos(a),
          v = sin(a) * R * sign,
          z = focal - s["Camera distance"] - R * c;
        if (!s["Back faces"] && c < 0) continue;
        let angle = a * sign;
        card(
          s["Solo card"] ? 0 : i,
          vertical ? 0 : v,
          vertical ? v : 0,
          C,
          C / ratio(i),
          {
            z,
            rx: vertical ? angle : 0,
            ry: vertical ? 0 : angle,
            mx: !s["Mirror media"],
            alpha: clamp(1 - s["Depth fade"] * (1 + c) * 0.5),
            curl: s.Surface === "Cylinder" ? [2, R, 0, 0] : null,
          },
        );
      }
      break;
    }
    case "Carousel": {
      const vertical = ["Up", "Down"].includes(D),
        d = ["Right", "Down"].includes(D) ? 1 : -1,
        dist = Math.max(10, C + G),
        angle = s["Travel angle"] * rad,
        length = vertical ? H : W,
        span = Math.min(
          Math.hypot(W, H),
          length / Math.max(0.01, abs(cos(angle))),
        ),
        lead = Math.min(
          floor(n / 2),
          floor(
            (span + C * (vertical ? (s["Solo card"] ? 0.75 : 0.5) : 0.7)) /
              (2 * dist),
          ),
        ),
        half = Math.min(
          48,
          Math.ceil((span + C * s["Focus scale"]) / dist / 2) + 1,
        ),
        x = u * n,
        beat = floor(x),
        phase = mod(x);
      // 同一步内按卡片的位置延迟启动。停留区结束前全部到达下一格。
      const hold = s.Hold,
        lag = (s.Stagger * (1 - hold) * 7) / 24;
      const slots = [];
      for (let j = -half; j <= half; j++) {
        const offset = clamp(
          (phase - Math.min(hold, Math.max(0, j + lead) * lag)) / (1 - hold),
        );
        const f = ease(offset, s),
          i = mod(beat + lead + j, n);
        const k = (f - j) * d,
          pos = k * dist;
        const focus =
          s["Scale focus"] === "Center"
            ? clamp(1 - abs(k))
            : s["Scale focus"] === "Start"
              ? clamp(-k * 0.4, -0.56, 1)
              : s["Scale focus"] === "End"
                ? clamp(k * 0.4, -0.56, 1)
                : 0;
        const scale = Math.max(0.08, 1 + (s["Focus scale"] - 1) * focus);
        const shift =
          pos +
          (["Start", "End"].includes(s["Scale focus"])
            ? (Math.sign(k) * C * (scale - 1)) / 2
            : 0);
        const cross = (i % 2 ? -1 : 1) * s.Weave * C * 0.005;
        const tilt =
          ({
            Fan: k,
            Uniform: 1,
            Alternate: (i % 2 ? -1 : 1) * clamp(k * 1.5, -1, 1) * -d,
          }[s.Tilt] || 0) *
          s["Tilt angle"] *
          rad;
        const width = (vertical ? C * ratio(i) : C) * scale;
        slots.push({ i, shift, cross, width, tilt, k });
      }
      // 负间距由运动方向决定遮挡。焦点放大时居中的卡片留在前景。
      if (G < 0) slots.sort((a, b) => b.k - a.k);
      else if (s["Scale focus"] === "Center")
        slots.sort((a, b) => abs(b.k) - abs(a.k));
      for (const { i, shift, cross, width, tilt, k } of slots) {
        const h = width / ratio(i);
        const alpha = s["Solo card"] ? clamp((0.55 - abs(k)) * 10) : 1;
        if (!alpha) continue;
        const xx = vertical ? cross : shift,
          yy = vertical ? shift : cross;
        card(
          i,
          xx * cos(angle) - yy * sin(angle),
          xx * sin(angle) + yy * cos(angle),
          width,
          h,
          { rz: tilt, alpha },
        );
      }
      break;
    }
  }
  for (let j = used; j < pool.length; j++) pool[j].visible = false;
  if (renderer.domElement.width !== w || renderer.domElement.height !== h)
    renderer.setSize(w, h, false);
  const kind = ["Off", "Flare", "Prism", "Bend"].indexOf(s.Distortion);
  const fx =
    (kind && (!s["With motion"] || speed > 0.0001)) ||
    s.Grain ||
    (s.name !== "Wall" && s["Edge fade"]);
  if (fx) {
    target.setSize(w, h);
    renderer.setRenderTarget(target);
  }
  renderer.render(scene, cam);
  if (fx) {
    renderer.setRenderTarget(null);
    let params = {
      frame: target.texture,
      aspect: [W / 1080, H / 1080],
      kind,
      lane: s.Lane === "Vertical" ? 1 : 0,
      strength:
        s.Amount *
        0.01 *
        (s["With motion"] ? speed : 1) *
        (s.Polarity === "In" ? -1 : 1) *
        (kind ? 1 : 0),
      reach: s.Reach / 50,
      split: s.Split,
      smear: s.Smear,
      grain: s.Grain,
      fade: s.name === "Wall" ? 0 : s["Edge fade"] || 0,
    };
    for (let k in params) uniforms[k].value = params[k];
    renderer.render(post, cam);
  }
  return renderer.domElement;
}
function layer(ctx, s, t, playing, aspect) {
  const { width: w, height: h } = ctx.canvas;
  ctx.save();
  ctx.globalAlpha *= s.Opacity;
  if (s.Background === "Media" && s.bg) {
    const { el } = asset(s.bg);
    if (el.naturalWidth) {
      let sc = Math.max(w / el.width, h / el.height);
      ctx.drawImage(
        el,
        (w - el.width * sc) / 2,
        (h - el.height * sc) / 2,
        el.width * sc,
        el.height * sc,
      );
    }
  } else {
    let bg = s.Color;
    if (s.Background === "Gradient") {
      let a = s["Gradient angle"] * rad,
        x = (sin(a) * w) / 2,
        y = (-cos(a) * h) / 2;
      bg = ctx.createLinearGradient(w / 2 - x, h / 2 - y, w / 2 + x, h / 2 + y);
      bg.addColorStop(0, s.Color);
      bg.addColorStop(1, s.End);
    }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();
  ctx.save();
  if (["Grayscale", "Sepia", "Invert"].includes(s.Effect))
    ctx.filter = s.Effect.toLowerCase() + "(1)";
  if (s.name === "Hole") {
    // 以洞口为中心的短光线随飞行方向移动，向两端透明过渡。
    const f =
      mod(((t + s.from + s.Offset) * s.Cycles) / s.Duration) *
      (s.Way === "In" ? -1 : 1);
    ctx.save();
    ctx.translate(
      w * (0.5 + (s["Shift X"] || 0) * 0.01),
      h * (0.5 + (s["Shift Y"] || 0) * 0.01),
    );
    for (let i = 0; i < 110; i++) {
      const a = i * 2.4,
        k = mod(i * 0.618 + f),
        r = (0.19 + 0.63 * k) * Math.min(w, h);
      ctx.strokeStyle =
        "rgba(150,185,255," +
        0.0015 *
          sin(pi * k) *
          (k < 0.4 ? s["Rays by the hole"] : s["Rays at the edges"]) +
        ")";
      ctx.beginPath();
      ctx.moveTo(r * cos(a), r * sin(a));
      ctx.lineTo(r * 1.12 * cos(a), r * 1.12 * sin(a));
      ctx.stroke();
    }
    ctx.restore();
  }
  if (s.media.length)
    ctx.drawImage(render(s, t + s.from, w, h, playing, aspect), 0, 0);
  ctx.restore();
}
export function draw(canvas, doc, t, playing = false) {
  const c = canvas.getContext("2d"),
    w = canvas.width,
    h = canvas.height,
    [i, local] = locate(doc.shots, t),
    s = doc.shots[i],
    aspect = doc.w / doc.h || w / h,
    prev = doc.shots[i - 1];
  c.clearRect(0, 0, w, h);
  let tr = s.join,
    len = Math.min(duration(s), s.seconds);
  if (!prev || tr === "Cut" || local >= len)
    layer(c, s, local, playing, aspect);
  else {
    const f = 0.5 - 0.5 * cos((pi * local) / len);
    c.save();
    if (tr === "Push" || tr === "Whip") c.translate(-w * f, 0);
    if (tr === "Dip") c.globalAlpha = clamp(1 - 2 * f);
    if (tr === "Blur" || tr === "Whip")
      c.filter = "blur(" + sin(f * pi) * w * 0.025 + "px)";
    layer(c, prev, duration(prev), false, aspect);
    c.restore();
    c.save();
    if (["Crossfade", "Zoom", "Blur"].includes(tr)) c.globalAlpha = f;
    if (tr === "Dip") c.globalAlpha = clamp(f * 2 - 1);
    if (["Slide", "Push", "Whip"].includes(tr)) c.translate(w * (1 - f), 0);
    if (tr === "Wipe") {
      c.beginPath();
      c.rect(0, 0, w * f, h);
      c.clip();
    }
    if (tr === "Iris") {
      c.beginPath();
      c.arc(w / 2, h / 2, (Math.hypot(w, h) * f) / 2, 0, tau);
      c.clip();
    }
    if (tr === "Zoom") {
      c.translate(w / 2, h / 2);
      c.scale(2 - f, 2 - f);
      c.translate(-w / 2, -h / 2);
    }
    if (tr === "Blur" || tr === "Whip")
      c.filter = "blur(" + sin(f * pi) * w * 0.025 + "px)";
    layer(c, s, local, playing, aspect);
    c.restore();
  }
  for (const l of [...doc.texts, doc.logo].filter(Boolean)) {
    if (t < l.start || t > l.end) continue;
    c.save();
    const f =
      l.animation === "None" || l.id
        ? 1
        : 1 - (1 - clamp(Math.min(t - l.start, l.end - t) / 0.55)) ** 3;
    c.globalAlpha = f * (l.opacity ?? 1);
    c.translate(
      (w * l.x) / 100,
      (h * l.y) / 100 + (l.animation === "Rise" ? h * 0.06 * (1 - f) : 0),
    );
    if (l.animation === "Scale") c.scale(0.65 + 0.35 * f, 0.65 + 0.35 * f);
    c.rotate((l.angle || 0) * rad);
    const size = (l.size * Math.min(w, h)) / 1080;
    if (l.id) {
      const e = asset(l.id).el;
      if (e.naturalWidth)
        c.drawImage(
          e,
          -size / 2,
          (-size * e.height) / e.width / 2,
          size,
          (size * e.height) / e.width,
        );
    } else {
      c.fillStyle = l.color;
      c.font = l.weight + " " + size + 'px "' + l.font + '", sans-serif';
      c.textAlign = "center";
      c.textBaseline = "middle";
      const lines = l.text.split("\n");
      lines.forEach((line, i) =>
        c.fillText(line, 0, (i - (lines.length - 1) / 2) * size * 1.1),
      );
    }
    c.restore();
  }
}
