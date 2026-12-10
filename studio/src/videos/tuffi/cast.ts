// Our cast as lit flat sprites in the 3D world. Each frame every character asks for a drawing (a key + a draw call);
// the pool keeps one canvas per distinct drawing, so soldiers marching in step share canvases (7 head shapes x 4
// outfits). Characters are yaw-only billboards shaded by cardShade() (scene tint, bright floor, side gradient toward
// the sun, painted crescent in the drawing); standing ones get a soft multiply contact blob. Effects are unlit cards.
// Cards, effects and blobs live on the NOINK layer so the world ink pass never outlines their quads.
import * as THREE from "three";
import {
  Pen, bodyFront, bodySide, KID, fxBurst, fxShadow, fxContact, Outfit, Expr, FrontOpts, SideOpts, fxSplash,
  elephant, EleOpts, fxPermit, fxPhoto, fxScissors, fxCrate, fxEgg, fxMud, fxToot, fxHat, fxPanel, fxShard, fxPlaster, fxDrum,
  REPORTER, DIRECTOR, OFFICIAL, folk1950,
} from "./toon";
import {
  FPS, SHOTS, SID, V3, W, WF, smooth, clamp01, D0, CAR_Y, CAR_W, MUD, DESK, PHOTO_T, MATT, TENT, CRATE, WAGON, TC, TL, TD,
  tauAt, carToWorld, tuffiLocalX, tuffiFall, CAR_STOP_X, STATION_X, carX,
} from "./story";
import { LIGHTS } from "./lights";
import { NOINK } from "./ink";
import { cardShade, blobMaterial, CARD_K } from "./cardshade";

// ---------------- canvas pool ----------------
type Entry = { cv: HTMLCanvasElement; tex: THREE.CanvasTexture; w: number; h: number };
export type Req = { key: string; w: number; h: number; k: number; draw: (p: Pen) => void; tex?: THREE.CanvasTexture };
const makeEntry = (w: number, h: number): Entry => {
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  return { cv, tex, w, h };
};
export class Pool {
  private live = new Map<string, Entry>();
  private free: Entry[] = [];
  private reqs: Req[] = [];
  req(key: string, w: number, h: number, k: number, draw: (p: Pen) => void) {
    const r: Req = { key: `${w}x${h}|${key}`, w, h, k, draw };
    this.reqs.push(r);
    return r;
  }
  flush() {
    const want = new Map<string, Req[]>();
    for (const r of this.reqs) { const l = want.get(r.key); if (l) l.push(r); else want.set(r.key, [r]); }
    for (const [key, e] of this.live) if (!want.has(key)) { this.live.delete(key); this.free.push(e); }
    for (const [key, rs] of want) {
      let e = this.live.get(key);
      if (!e) {
        const r = rs[0], i = this.free.findIndex((x) => x.w === r.w && x.h === r.h);
        e = i >= 0 ? this.free.splice(i, 1)[0] : makeEntry(r.w, r.h);
        const g = e.cv.getContext("2d")!;
        g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, e.w, e.h); g.setTransform(r.k, 0, 0, r.k, 0, 0);
        r.draw(new Pen(g));
        e.tex.needsUpdate = true;
        this.live.set(key, e);
      }
      for (const r of rs) r.tex = e.tex;
    }
    this.reqs = [];
  }
}

// ---------------- sprite meshes ----------------
const blank = (() => { const c = document.createElement("canvas"); c.width = c.height = 2; return new THREE.CanvasTexture(c); })();
export const SU = 0.00216; // metres per design unit: 1000 units = 2.16 m
export const SU_SWING = 2.3 / 1830; // swing canvas: rope of 1830 units = 2.3 m
const BODY = (() => { const g = new THREE.PlaneGeometry(600 * SU, 1000 * SU); g.translate(0, (975 - 500) * SU, 0); return g; })();
const CARD = new THREE.PlaneGeometry(1, 1);
export const SUE = 2.7 / 1000; // elephant canvas: 1000 x 800 units = 2.7 x 2.16 m, soles at y = 770
const ELEG = (() => { const g = new THREE.PlaneGeometry(1000 * SUE, 800 * SUE); g.translate(0, (770 - 400) * SUE, 0); return g; })();
/** world roots that hold actors (to find the scene's sun when world.ts does not pass it) */
const ROOTS = new Set<THREE.Object3D>();

/** lit flat character: cardShade() material, receives shadows (dims to the bright floor only), casts its silhouette
 *  when world.ts says so (golden). Drawn after the contact blobs (renderOrder 1). */
export class Actor {
  mesh: THREE.Mesh; mat: THREE.MeshLambertMaterial; dmat: THREE.MeshDepthMaterial; r: Req | null = null;
  constructor(parent: THREE.Object3D, geo: THREE.BufferGeometry = BODY) {
    this.mat = cardShade(new THREE.MeshLambertMaterial({ map: blank, alphaTest: 0.5, side: THREE.DoubleSide }));
    this.mat.alphaToCoverage = false; // A2C + MSAA left 1 px sky-depth seams on blurred far cards (POST)
    this.dmat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: blank, alphaTest: 0.5, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.customDepthMaterial = this.dmat;
    // rim width is in output pixels: tell the card shader the render height (1920 = 1080 x 1920 frame)
    this.mesh.onBeforeRender = (r) => { const rt = r.getRenderTarget(); CARD_K.uPx.value = (rt ? rt.height : r.domElement.height) / 1920; };
    this.mesh.castShadow = false; this.mesh.receiveShadow = true; this.mesh.visible = false;
    this.mesh.rotation.order = "YXZ"; this.mesh.renderOrder = 1; this.mesh.layers.set(NOINK);
    parent.add(this.mesh);
    ROOTS.add(parent);
  }
  bind() { const t = this.r?.tex; if (t) { this.mat.map = t; this.dmat.map = t; } }
  setGeo(k: "body" | "swing" | "ele") { const g = k === "ele" ? ELEG : BODY; if (this.mesh.geometry !== g) this.mesh.geometry = g; }
}
/** unlit effect card: hard cut-out (ink drawings), soft see-through (dust, mist) or a multiply ground blob */
export class Fx {
  mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; soft: THREE.MeshBasicMaterial; blob: THREE.MeshBasicMaterial; r: Req | null = null;
  constructor(parent: THREE.Object3D) {
    this.mat = new THREE.MeshBasicMaterial({ map: blank, alphaTest: 0.5, side: THREE.DoubleSide });
    this.mat.alphaToCoverage = false; // A2C + MSAA left 1 px sky-depth seams on blurred far cards (POST)
    this.soft = new THREE.MeshBasicMaterial({ map: blank, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.blob = blobMaterial(blank);
    this.mesh = new THREE.Mesh(CARD, this.mat);
    this.mesh.visible = false; this.mesh.layers.set(NOINK);
    parent.add(this.mesh);
  }
  use(soft: boolean) { this.mesh.material = soft ? this.soft : this.mat; }
  bind() {
    const t = this.r?.tex;
    if (!t) return;
    if (this.r!.key.includes("|blob|")) {
      // no mipmaps: at grazing views the mip chain averages the blob with its white surround and it fades out
      if (t.generateMipmaps) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; }
      this.blob.map = t; this.mesh.material = this.blob; this.mesh.renderOrder = 0.5;
    }
    else { this.mat.map = t; this.soft.map = t; this.mesh.renderOrder = 0; }
  }
}

// ---------------- placements ----------------
export type Place = {
  key: string; draw: (p: Pen) => void; x: number; y: number; z: number;
  scale?: number; mirror?: boolean; yaw?: number; geo?: "body" | "swing" | "ele"; roll?: number; size?: [number, number, number];
};
export type FxPlace = { key: string; cw: number; ch: number; draw: (p: Pen) => void; x: number; y: number; z: number; w: number; h: number; flat?: boolean; tiltX?: number; rot?: number; soft?: boolean };
/** sun = world direction TOWARD the sun (optional: when absent the scene's shadow-casting light is used) */
export type CamInfo = { pos: THREE.Vector3; right: THREE.Vector3; sun?: THREE.Vector3 };

const hh = (i: number, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
const q = (v: number, n = 120) => Math.round(v * n) / n;
const FOLK = [0, 1, 2, 3, 4, 5].map((v) => folk1950(v));
const PRESS = [0, 1, 2, 3].map((v) => REPORTER(v));
/** head-shape seed: 7 shapes, so marching soldiers in step still share canvases */
const seedOf = (i: number) => ((i * 5 + 3) % 7) + 1;
/** drawing resolution by distance: [canvas w, h, scale from the 600 x 1000 design]; sized for the 1440 x 2560 final */
const tier = (d: number): [number, number, number] =>
  d < 3.2 ? [1800, 3000, 3.0] : d < 6.5 ? [1080, 1800, 1.8] : d < 16 ? [480, 800, 0.8] : [240, 400, 0.4];

// ---------------- light ----------------
const SUN = new THREE.Vector3(0.5, 0.75, -0.4).normalize();
const tmp = new THREE.Vector3();
let LNAME: "day" | "golden" = "day";
const sunOf = (root: THREE.Object3D) => {
  let s: THREE.DirectionalLight | null = null;
  root.traverse((o) => { if (!s && o instanceof THREE.DirectionalLight && o.castShadow) s = o; });
  return s as THREE.DirectionalLight | null;
};
/** the sun of the world that is calling: the attached root whose sun target sits on this camera's view axis */
const findSun = (cam: CamInfo, out: THREE.Vector3) => {
  if (cam.sun) return out.copy(cam.sun).normalize();
  let best: THREE.DirectionalLight | null = null, err = Infinity;
  for (const r of ROOTS) {
    if (!r.parent) continue;
    const s = sunOf(r);
    if (!s) continue;
    const d = tmp.copy(s.target.position).sub(cam.pos), e = Math.abs(d.dot(cam.right)) / (d.length() || 1);
    if (e < err) { err = e; best = s; }
  }
  return best ? out.copy(best.position).sub(best.target.position).normalize() : out;
};
/** canvas angle the sun comes FROM on an upright card facing the camera, in 45-degree steps (small texture cache) */
const light2D = (cam: CamInfo, mirror: boolean) => {
  const sx = SUN.dot(cam.right) * (mirror ? -1 : 1), sy = -SUN.y;
  return Math.round(Math.atan2(sy, sx) / (Math.PI / 4)) * (Math.PI / 4);
};

/** front / side view and mirroring for someone at (x, z) walking along (dx, dz); fs = foreshortening of the walk */
const viewOf = (cam: CamInfo, x: number, z: number, dx: number, dz: number) => {
  const tx = cam.pos.x - x, tz = cam.pos.z - z, tl = Math.hypot(tx, tz) || 1;
  const c = (tx * dx + tz * dz) / tl;
  return { side: c < 0.57, mirror: dx * cam.right.x + dz * cam.right.z < 0, fs: Math.round(Math.sqrt(Math.max(0, 1 - c * c)) * 20) / 20 };
};

// ---------------- life: blinks and reaction timing ----------------
/** reference expression and action changes land 0-3 f before the word onset */
const LEAD = 2 / FPS;
/** eyelid 0 open .. 1 shut. Reference: gaps 0.5-2.3 s, 4-frame blink half / shut / shut / half, plus a blink across
 *  every expression swap (the shut frames hide the swap) */
const LID = [0.5, 1, 1, 0.5];
const lidAt = (t: number, i: number, swaps: number[] = []) => {
  const f = Math.round(t * FPS);
  for (const ts of swaps) { const k = f - Math.round((ts - LEAD) * FPS) + 1; if (k >= 0 && k < 4) return LID[k]; }
  let s = Math.round(-60 * hh(i, 9));
  for (let n = 0; s <= f && n < 400; n++) {
    const k = f - s;
    if (k >= 0 && k < 4) return LID[k];
    s += Math.round(15 + 54 * hh(i * 31 + n, 13)); // next blink 0.5-2.3 s later
  }
  return 0;
};
const fkey = (o: object) => JSON.stringify(o, (_k, v) => (typeof v === "number" ? q(v) : v));

type Who = { i: number; o: Outfit; okey: string };
/** one character drawing in the 600 x 1000 design space, sized by distance, lit from the scene's sun */
const person = (cam: CamInfo, who: Who, x: number, y: number, z: number, view: { side: boolean; mirror: boolean }, fo: FrontOpts, so: SideOpts, scale = 1): Place & { tierKey: string } => {
  const d = cam.pos.distanceTo(tmp.set(x, y + 1.2, z)) / scale;
  const [w, h, k] = tier(d);
  const mirror = view.side && view.mirror, light = light2D(cam, mirror), seed = seedOf(who.i);
  const f2: FrontOpts = { ...fo, light, seed }, s2: SideOpts = { ...so, light, seed };
  const key = view.side ? `S|${who.okey}|${fkey(s2)}` : `F|${who.okey}|${fkey(f2)}`;
  return {
    key, x, y, z, scale, mirror, tierKey: `${w}`,
    draw: (p) => (view.side ? bodySide(p, who.o, s2) : bodyFront(p, who.o, f2)),
    size: [w, h, k],
  };
};

/** ground shadow under a standing / sitting card (review rounds 2-4), multiply, blue-violet: a TIGHT contact pool right under
 *  the feet (~.5 on screen at the core) so nobody floats, plus by day (cards cast no real shadow) a lighter soft tail
 *  stretched AWAY from the sun, length ~1.6 m / tan(sun elevation), capped. Golden: world.ts casts real card shadows. */
const CONTACT: Record<"day" | "golden", [number, number, number]> = { day: [0.2, 0.21, 0.33], golden: [0.24, 0.2, 0.33] };
const TAIL: [number, number, number] = [0.42, 0.44, 0.62];
const toSrgb = (v: number) => { const c = clamp01(v); return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055; };
const hexOf = (c: [number, number, number], k: number) => "#" + c.map((v) => Math.round(255 * toSrgb(1 - (1 - v) * k)).toString(16).padStart(2, "0")).join("");
const blob = (out: Stage, x: number, y: number, z: number, sc = 1, k = 1) => {
  const hl = Math.hypot(SUN.x, SUN.z) || 1, ox = -SUN.x / hl, oz = -SUN.z / hl, rot = Math.atan2(-ox, -oz);
  if (LNAME === "day") {
    const el = Math.asin(Math.min(0.99, Math.max(0.1, SUN.y)));
    const len = Math.min(2.4, Math.max(0.5, 1.6 / Math.tan(el))) * sc, h = len + 0.55 * sc, c = 0.3 * h; // feet at v = .2 of the card
    const tc = hexOf(TAIL, k);
    out.fx.push({ key: `blob|shadow|${tc}`, cw: 128, ch: 256, draw: (p) => fxShadow(p, tc), x: x + ox * c, y: y + 0.018, z: z + oz * c,
      w: 0.72 * sc, h, flat: true, rot });
  }
  const cc = hexOf(CONTACT[LNAME], k);
  out.fx.push({ key: `blob|contact|${cc}`, cw: 128, ch: 128, draw: (p) => fxContact(p, cc), x: x + ox * 0.03 * sc, y: y + 0.022, z: z + oz * 0.03 * sc,
    w: 0.52 * sc, h: 0.4 * sc, flat: true, rot });
};

// ---------------- cast by scene ----------------
export type Stage = { places: Place[]; fx: FxPlace[] };
type Role = { i: number; o: Outfit; okey: string };
const R = (i: number, o: Outfit, okey: string): Role => ({ i, o, okey });

/** someone standing (front view) */
const stand = (cam: CamInfo, out: Stage, who: Role, x: number, y: number, z: number, fo: FrontOpts, swaps: number[] = [], scale = 1, shadow = true) => {
  const blink = fo.expr === "whistle" ? 0 : lidAt(T0, who.i, swaps);
  out.places.push(person(cam, who, x, y, z, { side: false, mirror: !!fo.facing && fo.facing < 0 }, { mode: "stand", blink, ...fo }, {}, scale));
  if (shadow) blob(out, x, y, z, scale);
};
let T0 = 0; // time of the frame being staged (for blinks)

/** someone walking / running along (dx, dz) at speed v (m/s): side or front view by the lens, planted 0.8 m steps */
const walker = (cam: CamInfo, out: Stage, who: Role, x: number, z: number, dx: number, dz: number, v: number, expr: Expr, extra: FrontOpts = {}, y = 0) => {
  const view = viewOf(cam, x, z, dx, dz), ph = q(((T0 * v) / 1.6 + hh(who.i, 5)) % 1, 120);
  const blink = lidAt(T0, who.i);
  const fo: FrontOpts = { mode: v > 2 ? "march" : "stroll", phase: ph, expr, blink, ...extra };
  const so: SideOpts = { mode: "march", phase: ph, expr, blink, stomp: v > 2 ? 0.8 : 0.5, stride: view.fs * Math.min(1.4, v / 1.6) };
  out.places.push(person(cam, who, x, y, z, view, fo, so));
  blob(out, x, y, z);
};

const burst = (out: Stage, t: number, t0: number, x: number, y: number, z: number, size: number, dur = 5 / FPS) => {
  if (t < t0 || t >= t0 + dur) return;
  const u = q((t - t0) / dur, 30);
  out.fx.push({ key: `burst${u}`, cw: 500, ch: 500, draw: (p) => fxBurst(p, u), x, y, z, w: size, h: size });
};

// ---------------- Tuffi ----------------
const eleTier = (d: number): [number, number, number] => {
  const k = d < 3.4 ? 1.7 : d < 7 ? 1.15 : d < 16 ? 0.6 : 0.3;
  return [Math.round(1000 * k), Math.round(800 * k), k];
};
/** Tuffi as a side-view card heading along world x (dir +1 / -1) */
const ele = (cam: CamInfo, out: Stage, x: number, y: number, z: number, dir: number, o: EleOpts, scale = 1, roll = 0, shadow = true) => {
  const mirror = dir * cam.right.x < 0, light = light2D(cam, mirror);
  const d = cam.pos.distanceTo(tmp.set(x, y + 1, z)) / scale;
  const [w, h, k] = eleTier(d);
  const oo: EleOpts = { ...o, light, blink: o.blink ?? lidAt(T0, 7) };
  out.places.push({ key: `E|${fkey(oo)}`, x, y, z, scale, mirror, geo: "ele", roll: mirror ? -roll : roll, size: [w, h, k], draw: (p) => elephant(p, oo) });
  if (shadow) blob(out, x, y, z, 2.2 * scale);
};
const runPh = (t: number, rate: number) => q((t * rate) % 1, 24);
const flash = (out: Stage, t: number, t0: number, x: number, y: number, z: number) => {
  if (t < t0 || t >= t0 + 4 / FPS) return;
  const u = q((t - t0) / (4 / FPS), 8);
  out.fx.push({ key: `flash${u}`, cw: 500, ch: 500, draw: (p) => fxBurst(p, u, "#ffffff", 12, 30, 230), x, y, z, w: 0.9, h: 0.9 });
};
const cw = (t: number, p: V3) => carToWorld(t, p);
/** a reporter with his camera up (k: 0.5 raised to the eye) */
const reporter = (cam: CamInfo, out: Stage, i: number, p: V3, expr: Expr, extra: FrontOpts = {}, shadow = true) =>
  stand(cam, out, R(i, PRESS[i % 4], `p${i % 4}`), p[0], p[1], p[2], { expr, prop: ["camera", 0.55], ...extra }, [], 1, shadow);

// ---- the scenes ----
/** hook: Tuffi in the air beside the broken car; reporters gaping at the hole; panels and glass flying */
const hookFly = (cam: CamInfo, t: number, out: Stage, tau: number) => {
  const fl = tuffiFall(tau);
  ele(cam, out, fl.p[0], fl.p[1], fl.p[2], 1, { pose: fl.phase === "mud" ? "sit" : "fly", expr: "shock", ear: 1, trunk: 0.75, phase: 0 }, 1, fl.roll, false);
  holeCrew(cam, out, tau);
  debris(out, tau);
};
const holeCrew = (cam: CamInfo, out: Stage, tau: number, cams = false) => {
  const lx = tuffiLocalX(TC);
  [[lx - 0.7, -0.55, "shock"], [lx + 0.75, -0.6, "shock"], [lx + 0.05, -0.35, "nervous"]].forEach(([x, z, e], k) => {
    const p = cw(tau, [x as number, 0, z as number]);
    if (cams || k < 2) reporter(cam, out, 40 + k, p, e as Expr, { up: k === 2 ? 0.8 : undefined }, false);
    else stand(cam, out, R(43, FOLK[2], "f2"), p[0], p[1], p[2], { expr: "shock", up: 0.9 }, [], 1, false);
  });
};
const debris = (out: Stage, tau: number) => {
  const u = tau - TC;
  if (u < 0 || u > 3) return;
  const lx = tuffiLocalX(TC), h = cw(TC, [lx, 1.3, -CAR_W / 2]);
  for (let k = 0; k < 9; k++) {
    const vx = (hh(k, 1) - 0.5) * 3, vz = -1.5 - 2.5 * hh(k, 2), vy = 1 + 2.5 * hh(k, 3);
    const y = h[1] + vy * u - 4.9 * u * u;
    if (y < 0) continue;
    const panel = k < 3, s = panel ? 0.9 : 0.25;
    out.fx.push({ key: panel ? "panel" : "shard", cw: panel ? 300 : 120, ch: panel ? 400 : 120, draw: panel ? fxPanel : fxShard,
      x: h[0] + vx * u, y, z: h[2] + vz * u, w: s, h: panel ? s * 1.33 : s, rot: u * (3 + k) + k });
  }
};
const mudSplash = (out: Stage, t: number, size = 4.5) => {
  const u = (t - TL) / 0.9;
  if (u < 0 || u >= 1) return;
  const uu = q(u, 24);
  out.fx.push({ key: `mud${uu}`, cw: 800, ch: 800, draw: (p) => fxMud(p, uu), x: MUD[0], y: size * 0.36, z: MUD[2] + 0.3, w: size, h: size });
  const v = q(Math.min(0.99, u * 1.2), 24);
  out.fx.push({ key: `spl${v}`, cw: 800, ch: 800, draw: (p) => fxSplash(p, v), x: MUD[0] - 1.6, y: size * 0.3, z: MUD[2] + 1.6, w: size * 0.8, h: size * 0.8 });
};
/** "and walked away": dripping, pleased, wading toward the bank */
const away = (cam: CamInfo, t: number, out: Stage, t0: number, plaster = false) => {
  const x = MUD[0] + 0.4 + 0.75 * (t - t0);
  ele(cam, out, x, -0.05, MUD[2] - 0.2, 1, { pose: "wade", phase: runPh(t, 0.9), expr: plaster ? "smug" : "happy", wet: true, mud: 0.8, plaster, trunk: 0.15, ear: 0.2 }, 1, 0, false);
};
/** est: a few people on the north quay */
const strollers = (cam: CamInfo, t: number, out: Stage, x0: number) => {
  [[x0, 13.6, 1, 1.0], [x0 + 7, 14.4, -1, 0.9], [x0 - 6, 15.2, 1, 0.8]].forEach(([x, z, d, v], k) =>
    walker(cam, out, R(60 + k, FOLK[(k * 2 + 1) % 6], `f${(k * 2 + 1) % 6}`), x + d * v * t, z, d, 0, v, k === 1 ? "smile" : "neutral", {}, D0));
};
/** circus: the director with Tuffi by the wagon; he points up at the track on "take a baby elephant for a ride" */
const circus = (cam: CamInfo, t: number, out: Stage) => {
  const pt = q(smooth((t - W(40) + 0.1) / 0.3), 10);
  stand(cam, out, R(1, DIRECTOR, "dir"), -53.0, D0, 14.9, { expr: t > W(40) ? "grin" : "smile", point: t > W(40) - 0.2 ? pt : undefined, facing: -1 }, [W(40)]);
  ele(cam, out, -56.8, D0, 16.6, -1, { pose: "stand", expr: t > W(42) ? "happy" : "calm", trunk: 0.15 + 0.1 * Math.sin(t * 2), phase: 0 });
  strollers(cam, t, out, -44 - t * 0.2);
};
/** tuffi: her close-up; then the official stamps the permit on "yes" */
const tuffiCU = (cam: CamInfo, t: number, out: Stage) => {
  if (t < W(54) - 0.1) {
    ele(cam, out, -55.8, D0, 16.4, -1, { pose: "stand", expr: t > W(51) ? "happy" : "calm", trunk: 0.25 + 0.15 * Math.sin(t * 2.2), ear: 0.15 });
    stand(cam, out, R(1, DIRECTOR, "dir"), -53.9, D0, 16.0, { expr: "grin", facing: -1 });
    return;
  }
  const th = W(57) - LEAD, n = (t - th) * FPS;
  const k = n < -11 ? 0.15 : n < -7 ? 0.15 * (1 - smooth((n + 11) / 4)) : n < 0 ? 0 : n < 10 ? 1 : 1 - 0.85 * smooth((n - 10) / 8);
  stand(cam, out, R(2, OFFICIAL, "off"), DESK[0] - 0.1, D0, DESK[2] + 0.7, { expr: t >= th ? "smile_closed" : "stern", prop: ["stamp", q(k, 20)] }, [th]);
  out.fx.push({ key: `permit${t >= th ? 1 : 0}`, cw: 800, ch: 560, draw: (p) => fxPermit(p, t >= th ? 1 : 0), x: DESK[0], y: D0 + 0.99, z: DESK[2] + 0.05, w: 0.7, h: 0.49, flat: true });
  burst(out, t, th, DESK[0] + 0.1, D0 + 1.05, DESK[2] + 0.1, 0.5, 4 / FPS);
};
/** board: reporters squeezing in through the doors; flashes going off; Tuffi inside */
const board = (cam: CamInfo, t: number, out: Stage) => {
  const y = CAR_Y, t0 = SHOTS[SID.board - 1].a / FPS;
  ele(cam, out, STATION_X - 1.0, y, 0, 1, { pose: "stand", expr: "calm", trunk: 0.2 }, 1, 0, false);
  for (let k = 0; k < 6; k++) {
    const x = -71.8 + 0.85 * k - (k % 2) * 0.3, z0 = 2.7 + 0.55 * (k % 3), v = 0.75;
    const z = Math.max(1.6 + 0.25 * k, z0 - v * (t - t0 - 0.25 * k));
    if (z > 1.65 + 0.25 * k) walker(cam, out, R(10 + k, PRESS[k % 4], `p${k % 4}`), x, z, 0, -1, v, k % 2 ? "grin" : "smile", { prop: ["camera", 0.5] }, y);
    else reporter(cam, out, 10 + k, [x, y, z], k % 2 ? "grin" : "smile");
    flash(out, t, t0 + 0.6 + 0.73 * k, x + 0.25, y + 1.85, z - 0.1);
  }
  stand(cam, out, R(1, DIRECTOR, "dir"), -71.8, y, 2.2, { expr: "grin", wave: q(Math.sin(t * 6), 10) });
};
/** sway: exterior (car pulling out, Tuffi in a window), then inside close on Tuffi getting nervous */
const sway = (cam: CamInfo, t: number, out: Stage) => {
  ele(cam, out, ...cw(t, [tuffiLocalX(t), 0, 0]), 1, { pose: "stand", expr: t > W(72) ? "nervous" : "calm", ear: t > W(72) ? 0.5 + 0.3 * Math.sin(t * 9) : 0.1, trunk: 0.1 }, 1, 0, false);
  carCrew(cam, t, out, t > W(73) ? "nervous" : "smile");
};
const carCrew = (cam: CamInfo, t: number, out: Stage, expr: Expr, panic = 0) => {
  const spots: [number, number][] = [[1.9, -0.8], [3.0, -0.45], [-2.9, -0.7], [-4.0, -0.4]];
  spots.forEach(([x, z], k) => {
    const wob = panic * 0.06 * Math.sin(t * 17 + k);
    reporter(cam, out, 20 + k, cw(t, [x + wob, 0, z]), expr, panic ? { up: k % 2 ? 1 : undefined, prop: k % 2 ? null : ["camera", 0.55], tilt: (k % 2 ? 1 : -1) * 6 * panic } : {}, false);
  });
  stand(cam, out, R(1, DIRECTOR, "dir"), ...cw(t, [-2.4, 0, -0.85]), { expr: panic ? "shock" : "smile", up: panic ? 0.9 : undefined, wave: panic ? 0.9 : undefined }, [], 1, false);
};
/** panic: the trumpet, then the run */
const panic = (cam: CamInfo, t: number, out: Stage) => {
  const running = t >= W(80) - LEAD, x = tuffiLocalX(t), vx = tuffiLocalX(t + 0.03) - x;
  const tooting = t >= W(78) - LEAD && t < W(80);
  ele(cam, out, ...cw(t, [x, 0, 0]), running ? (vx >= 0 ? 1 : -1) : 1,
    { pose: running ? "run" : "stand", phase: running ? runPh(t, 2.6) : 0, expr: tooting ? "trumpet" : running ? "shock" : "nervous", trunk: tooting ? 1 : running ? 0.55 : 0.2, ear: tooting || running ? 1 : 0.6 }, 1, 0, false);
  if (tooting) {
    const tp = cw(t, [x + 1.6, 2.0, 0.1]), u = q(((t - W(78)) * 2) % 1, 12);
    out.fx.push({ key: `toot${u}`, cw: 400, ch: 400, draw: (p) => fxToot(p, u), x: tp[0], y: tp[1], z: tp[2], w: 1.2, h: 1.2, rot: -0.6 });
  }
  carCrew(cam, t, out, t >= W(78) ? "shock" : "nervous", t >= W(78) ? 1 : 0);
  if (running) for (let k = 0; k < 3; k++) {
    const u = (t - W(80) - 0.3 * k) / 1.2;
    if (u < 0 || u > 1) continue;
    const p = cw(t, [3.5 - 4 * k + u * 1.5, 1.9 + 0.9 * Math.sin(u * Math.PI), -0.2]);
    out.fx.push({ key: `hat${k}`, cw: 300, ch: 200, draw: (pp) => fxHat(pp, ["#5a4a3c", "#3a3a40", "#6e5a44"][k]), x: p[0], y: p[1], z: p[2], w: 0.42, h: 0.28, rot: u * 6 });
  }
};
/** crash: the wall bursts, she hangs in the air, then drops into the mud */
const crash = (cam: CamInfo, t: number, out: Stage) => {
  const fl = tuffiFall(t);
  if (fl.phase === "car") ele(cam, out, ...fl.p, 1, { pose: "run", phase: runPh(t, 2.6), expr: "shock", ear: 1, trunk: 0.5 }, 1, 0, false);
  else ele(cam, out, ...fl.p, 1, { pose: fl.phase === "mud" ? "sit" : "fly", expr: fl.phase === "mud" ? "dazed" : "shock", ear: 1, trunk: fl.phase === "drop" ? 1 : 0.7, wet: fl.phase === "mud" }, 1, fl.roll, fl.phase === "mud");
  if (t >= TC) holeCrew(cam, out, t);
  debris(out, t);
  burst(out, t, TC, ...cw(TC, [tuffiLocalX(TC), 1.3, -CAR_W / 2 - 0.2]), 3.2, 6 / FPS);
  mudSplash(out, t);
};
/** lucky: sitting in the mud */
const lucky = (cam: CamInfo, t: number, out: Stage) => {
  ele(cam, out, MUD[0], MUD[1] - 0.2, MUD[2], 1, { pose: "sit", expr: t > W(108) - LEAD ? "happy" : "dazed", wet: true, mud: 1, trunk: 0.3 + 0.2 * Math.sin(t * 3), ear: 0.2 }, 1, 0, false);
  for (let k = 0; k < 6; k++) {
    const a = k * 1.1, r = 2.2 + 0.6 * hh(k, 4);
    out.fx.push({ key: "mudblob", cw: 128, ch: 128, draw: (p) => p.ell(64, 64, 50, 34, "#5e4028", 6), x: MUD[0] + r * Math.cos(a), y: 0.1, z: MUD[2] + 0.6 * r * Math.sin(a), w: 0.5, h: 0.35, flat: true });
  }
};
/** photog: every photographer at the hole, cameras pointed the wrong way */
const photog = (cam: CamInfo, t: number, out: Stage) => {
  const tau = Math.max(t, TC + 6), lx = tuffiLocalX(TC);
  [[lx - 0.75, -0.7, "shock"], [lx + 0.7, -0.75, "nervous"], [lx - 0.05, -0.45, "dazed"], [lx + 1.6, -0.4, "shock"], [lx - 1.5, -0.4, "nervous"]].forEach(([x, z, e], k) =>
    reporter(cam, out, 40 + k, cw(tau, [x as number, 0, z as number]), e as Expr, { look: -1 }, false));
};
/** montage: the cut-out pasted in */
const montage = (cam: CamInfo, t: number, out: Stage) => {
  const k = q(smooth((t - W(124)) / (W(127) - W(124))), 20);
  out.fx.push({ key: `photo${k}`, cw: 680, ch: 900, draw: (p) => fxPhoto(p, k), x: PHOTO_T[0], y: D0 + 0.94, z: PHOTO_T[2], w: 0.68, h: 0.9, flat: true });
  const op = q(0.5 + 0.5 * Math.sin(t * 7), 6);
  out.fx.push({ key: `sc${op}`, cw: 400, ch: 400, draw: (p) => fxScissors(p, op), x: PHOTO_T[0] + 0.55, y: D0 + 0.95, z: PHOTO_T[2] + 0.28, w: 0.4, h: 0.4, flat: true, rot: 0.6 });
};
/** physics: the landing slowly; then a kid lands softly on a mattress and an egg does not land softly on the street */
const physics = (cam: CamInfo, t: number, out: Stage) => {
  if (t < W(132) - 0.1) {
    const tau = tauAt(SID.physics, t), fl = tuffiFall(tau);
    ele(cam, out, ...fl.p, 1, { pose: fl.phase === "mud" ? "sit" : "fly", expr: fl.phase === "mud" ? "dazed" : "shock", ear: 1, trunk: 1, wet: fl.phase === "mud" }, 1, fl.roll, false);
    mudSplash(out, tau);
    return;
  }
  const tl = W(134) - LEAD, u = t - tl;
  const y = u < 0 ? D0 + 0.32 + Math.max(0, -u) * 1.6 + 0.2 : D0 + 0.32 - 0.12 * Math.sin(Math.min(1, u / 0.25) * Math.PI) * Math.exp(-u * 2);
  stand(cam, out, R(70, KID, "kid"), MATT[0], y, MATT[2], { expr: u < 0 ? "shock" : "relief", up: 0.9 }, [tl], 0.72, false);
  const te = W(138) - LEAD, ue = t - te;
  const ey = ue < 0 ? D0 + 0.12 + Math.min(1.6, -ue * 2.2) : D0 + 0.06;
  if (t > W(135) - 0.4) out.fx.push({ key: `egg${ue >= 0 ? 1 : 0}`, cw: 300, ch: 300, draw: (p) => fxEgg(p, ue >= 0 ? 1 : 0), x: MATT[0] + 0.05, y: ey, z: MATT[2] - 1.05, w: 0.32, h: 0.32 });
  burst(out, t, te, MATT[0] + 0.05, D0 + 0.15, MATT[2] - 1.05, 0.6, 4 / FPS);
};
/** hurt: two reporters and a passenger with plasters */
const hurt = (cam: CamInfo, t: number, out: Stage) => {
  const sp: [number, Outfit, string, Expr][] = [[-44.3, PRESS[0], "p0", "pained"], [-43.3, PRESS[1], "p1", "dazed"], [-42.3, FOLK[3], "f3", "pained"]];
  sp.forEach(([x, o, k2, e], k) => {
    stand(cam, out, R(80 + k, o, k2), x, D0, 16.0 + 0.3 * (k % 2), { expr: e, prop: k < 2 ? ["camera", 0.0] : null });
    out.fx.push({ key: "plaster", cw: 160, ch: 160, draw: fxPlaster, x: x + 0.12 * (k % 2 ? -1 : 1), y: D0 + 1.66 - (k === 2 ? 0.08 : 0), z: 16.0 + 0.3 * (k % 2) - 0.25, w: 0.2, h: 0.2 });
  });
};
/** fined: the director and the official with their fines */
const fined = (cam: CamInfo, t: number, out: Stage) => {
  stand(cam, out, R(1, DIRECTOR, "dir"), -52.8, D0, 15.7, { expr: t > W(166) - LEAD ? "nervous" : "neutral", prop: ["slip", 0.4], facing: 1 }, [W(166)]);
  stand(cam, out, R(2, OFFICIAL, "off"), -51.4, D0, 15.5, { expr: t > W(166) - LEAD ? "pained" : "stern", prop: ["slip", 0.4], facing: -1 }, [W(166)]);
};
/** later (golden): Tuffi grown up, in a circus blanket, on a drum by the tent; the director waves */
const later = (cam: CamInfo, t: number, out: Stage) => {
  const x = TENT[0] - 3.5, z = TENT[2] + 6.5;
  out.fx.push({ key: "drum", cw: 260, ch: 240, draw: fxDrum, x, y: D0 + 0.5, z, w: 1.4, h: 1.3 });
  ele(cam, out, x, D0 + 0.95, z - 0.05, 1, { pose: "stand", expr: "happy", blanket: true, trunk: 0.7 + 0.2 * Math.sin(t * 2), ear: 0.2 }, 1.35, 0, false);
  stand(cam, out, R(1, { ...DIRECTOR, moustache: "#d9d6d0" }, "dirOld"), x - 1.9, D0, z + 1.6, { expr: "smile_closed", wave: q(Math.sin(t * 5), 10), facing: 1 });
  [[x + 1.6, z + 3.0], [x + 0.9, z + 3.6], [x + 2.4, z + 3.2]].forEach(([kx, kz], k) => stand(cam, out, R(90 + k, k === 1 ? KID : FOLK[k], k === 1 ? "kid" : `f${k}`), kx, D0, kz, { expr: "smile_closed", up: k === 1 ? 0.8 : undefined }, [], k === 1 ? 0.72 : 1));
};
const milk = (cam: CamInfo, t: number, out: Stage) => {
  out.fx.push({ key: "crate", cw: 700, ch: 600, draw: fxCrate, x: CRATE[0], y: D0 + 0.43, z: CRATE[2], w: 1.0, h: 0.86 });
};
/** dives: evening strollers on the quay */
const dives = (cam: CamInfo, t: number, out: Stage) => strollers(cam, t, out, 4);

/** everything with a face in shot `id` at time t */
export const stage = (id: number, t: number, cam: CamInfo): Stage => {
  const out: Stage = { places: [], fx: [] };
  const s = SHOTS[id - 1], tau = tauAt(id, t);
  LNAME = s.light; T0 = t;
  findSun(cam, SUN);
  switch (s.set) {
    case "hook": hookFly(cam, t, out, tau); break;
    case "away": away(cam, t, out, W(14) - 0.5); break;
    case "est": strollers(cam, t, out, -30); break;
    case "circus": circus(cam, t, out); break;
    case "tuffi": tuffiCU(cam, t, out); break;
    case "board": board(cam, t, out); break;
    case "sway": sway(cam, t, out); break;
    case "panic": panic(cam, t, out); break;
    case "crash": crash(cam, t, out); break;
    case "lucky": lucky(cam, t, out); break;
    case "photog": photog(cam, t, out); break;
    case "montage": montage(cam, t, out); break;
    case "physics": physics(cam, t, out); break;
    case "wade": away(cam, t, out, W(139) - 1.5, true); break;
    case "hurt": hurt(cam, t, out); break;
    case "fined": fined(cam, t, out); break;
    case "later": later(cam, t, out); break;
    case "milk": milk(cam, t, out); break;
    case "dives": dives(cam, t, out); break;
    default: break;
  }
  return out;
};
void WF; void TD; void carX; void CAR_STOP_X; void WAGON; void clamp01; void bodySide; void bodyFront; 
export { FPS };
