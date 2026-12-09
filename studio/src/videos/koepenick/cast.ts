// Our cast as lit flat sprites in the 3D world. Each frame every character asks for a drawing (a key + a draw call);
// the pool keeps one canvas per distinct drawing, so soldiers marching in step share canvases (7 head shapes x 4
// outfits). Characters are yaw-only billboards shaded by cardShade() (scene tint, bright floor, side gradient toward
// the sun, painted crescent in the drawing); standing ones get a soft multiply contact blob. Effects are unlit cards.
// Cards, effects and blobs live on the NOINK layer so the world ink pass never outlines their quads.
import * as THREE from "three";
import {
  Pen, bodyFront, bodySide, KID, fxBurst, fxCreak, fxShadow, fxContact, Outfit, Expr, FrontOpts, SideOpts,
  worker, FOREMAN, PAINTER, FIREMAN, SAILOR, JUDGE, SUIT, ENGINEER, folk1919, fxHoney, fxThermo, fxSmell, fxBreath, fxRivet, fxPlan,
} from "./toon";
import {
  FPS, SHOTS, SID, V3, W, TB, SILL, TABLE, RIVETS, runnerX, streetFront, floodH, sAt, groanAt, smooth, clamp01,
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
  scale?: number; mirror?: boolean; yaw?: number; geo?: "body" | "swing"; roll?: number; size?: [number, number, number];
};
export type FxPlace = { key: string; cw: number; ch: number; draw: (p: Pen) => void; x: number; y: number; z: number; w: number; h: number; flat?: boolean; tiltX?: number; rot?: number; soft?: boolean };
/** sun = world direction TOWARD the sun (optional: when absent the scene's shadow-casting light is used) */
export type CamInfo = { pos: THREE.Vector3; right: THREE.Vector3; sun?: THREE.Vector3 };

const hh = (i: number, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
const q = (v: number, n = 120) => Math.round(v * n) / n;
const FOLK = [0, 1, 2, 3, 4, 5].map((v) => folk1919(v));
const WORK = [0, 1, 2, 3].map((v) => worker(v));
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

// ---- small painted props ----
const bucket = (p: Pen) => {
  p.poly([[50, 70], [150, 70], [138, 190], [62, 190]], "#9aa3ad", 7);
  p.ell(100, 70, 50, 14, "#5f6872", 6);
  p.arc(100, 70, 46, 52, 180, 360, 6);
};
/** flung molasses: a few glossy brown globs */
const glop = (p: Pen) => {
  for (const [x, y, r] of [[100, 110, 52], [168, 70, 30], [52, 52, 22], [150, 160, 20]] as const) { p.ell(x, y, r, r * 0.9, "#4a1f0a", 7); p.ell(x - r * 0.35, y - r * 0.35, r * 0.28, r * 0.18, "#c9864a", 0); }
};
/** globs thrown off the crest of the wave where it runs down the street */
const spray = (cam: CamInfo, t: number, out: Stage, s: number) => {
  if (s <= 0.6) return;
  const front = streetFront(s);
  if (front <= 0) return;
  for (let k = 0; k < 10; k++) {
    const z = -5.5 + 11 * hh(k, 21), u = (t * 0.9 + hh(k, 22)) % 1, x = front + 0.4 + 2.6 * u;
    const H = floodH(front - 1, z, s);
    if (H < 0.6) continue;
    const y = H * (0.75 + 0.5 * u) + 1.4 * u - 2.4 * u * u;
    if (y < 0.1) continue;
    const sz = 0.35 + 0.35 * hh(k, 23);
    out.fx.push({ key: "glop", cw: 220, ch: 220, draw: glop, x, y, z, w: sz, h: sz, rot: u * 4 + k });
  }
};
const sparkle = (p: Pen) => {
  p.poly([[100, 10], [114, 86], [190, 100], [114, 114], [100, 190], [86, 114], [10, 100], [86, 86]], "#ffffff", 0);
};

// ---- the scenes ----
/** hook: people running down Commercial Street just ahead of the brown wall */
const hookRun = (cam: CamInfo, t: number, out: Stage) => {
  const s = sAt(SID.hook, t), front = streetFront(s);
  for (let k = 0; k < 5; k++) {
    const gap = 3.5 + 3.6 * k + 1.4 * hh(k, 3) - 0.25 * t, z = [-1.2, 2.0, 0.4, 3.4, -2.6][k];
    const who = R(10 + k, FOLK[(k * 2 + 1) % 6], `f${(k * 2 + 1) % 6}`);
    walker(cam, out, who, front + gap, z, 1, 0, 4.2, k % 2 ? "shock" : "nervous", { look: -1 });
  }
};
/** est: three workers at the tank's foot */
const estWorkers = (cam: CamInfo, t: number, out: Stage) => {
  const spots: [number, number, Expr][] = [[11.1, -11.6, "neutral"], [12.7, -10.5, "smile"], [9.3, -12.4, "whistle"]];
  spots.forEach(([x, z, expr], k) => stand(cam, out, R(20 + k, WORK[k], `w${k}`), x, 0, z, { expr, look: k === 1 ? -1 : 0, facing: k === 2 ? 1 : 0 }));
};
/** build (1915, golden): riveters hammering on the scaffold, the foreman waving them on; then the bucket that was never used */
const buildCrew = (cam: CamInfo, t: number, out: Stage) => {
  const rivs: [number, number, number][] = [[1, 3.04, -13.55], [5, 6.04, -14.54], [-3, 3.04, -13.4]];
  rivs.forEach(([x, y, z], k) => {
    const ph = (t * 2.6 + k * 0.37) % 1, kk = ph < 0.2 ? smooth(ph / 0.2) : ph < 0.3 ? 1 : 1 - smooth((ph - 0.3) / 0.5);
    stand(cam, out, R(30 + k, WORK[(k + 1) % 4], `w${(k + 1) % 4}`), x, y, z, { expr: "stern", prop: ["hammer", q(kk, 20)], facing: 1 }, [], 1, false);
    const hit = t - ((t * 2.6 + k * 0.37) % 1) / 2.6 + 0.2 / 2.6;
    burst(out, t, hit, x + 0.45, y + 1.35, z - 0.25, 0.45, 3 / FPS);
  });
  const wv = q(Math.sin(t * 8), 20);
  stand(cam, out, R(35, FOREMAN, "foreman"), 5.2, 0, -8.8, { expr: "grin", wave: wv, facing: -1 });
  out.fx.push({ key: "bucket", cw: 200, ch: 200, draw: bucket, x: -3.2, y: 0.2, z: -12.9, w: 0.4, h: 0.4 });
  stand(cam, out, R(36, WORK[2], "w2"), -2.35, 0, -12.5, { expr: "whistle", facing: 1 });
};
/** paint: the painter on his ladder, then grinning at the foot of the brown tank */
const painter = (cam: CamInfo, t: number, out: Stage) => {
  const k = q(0.5 + 0.5 * Math.sin(t * 9), 12);
  if (t < W(69) - 0.1) {
    stand(cam, out, R(40, PAINTER, "painter"), -2.7, 3.36, -13.6, { expr: "whistle", prop: ["brush", k], facing: -1 }, [], 1, false);
  } else {
    stand(cam, out, R(40, PAINTER, "painter"), 6.2, 0, -12.6, { expr: "grin", prop: ["brush", 0.2] });
    out.fx.push({ key: "bucket", cw: 200, ch: 200, draw: bucket, x: 6.9, y: 0.2, z: -12.4, w: 0.4, h: 0.4 });
  }
};
/** cold / mild: the same neighbour on the same corner; the thermometer on the wall */
const neighbour = (cam: CamInfo, t: number, out: Stage, mild: boolean) => {
  const shiver = mild ? 0 : 0.025 * Math.sin(t * 60);
  stand(cam, out, R(50, FOLK[2], "f2"), 8.2 + shiver, 0, 6.9, { expr: mild ? "smile" : "pained", look: mild ? 0 : -1 });
  out.fx.push({ key: `thermo${mild ? 1 : 0}`, cw: 600, ch: 960, draw: (p) => fxThermo(p, mild ? 0.65 : 0.12), x: 9.4, y: 1.5, z: 7.9, w: 0.5, h: 0.8 });
  if (!mild) for (let n = 0; n < 2; n++) {
    const u = ((t + n * 0.9) % 1.8) / 1.8;
    if (u > 0.7) continue;
    const uu = q(u / 0.7, 20);
    out.fx.push({ key: `breath${uu}`, cw: 300, ch: 300, draw: (p) => fxBreath(p, uu), x: 8.2 + cam.right.x * (0.18 + 0.3 * uu), y: 1.52 + 0.08 * uu, z: 6.9 + cam.right.z * (0.18 + 0.3 * uu) - 0.05, w: 0.5, h: 0.5, soft: true });
  }
  if (mild) walker(cam, out, R(51, FOLK[3], "f3"), 3 + 0.9 * (t - W(76)), 5.6, 1, 0, 0.9, "smile");
};
/** groan: creaks at the seam, then rivets shot out of it */
const SEAM: V3 = [0.2, 3.7, -14.05];
const groanFx = (cam: CamInfo, t: number, out: Stage) => {
  const g = groanAt(t);
  if (g > 0) creakFx(t, [[SEAM[0] - 0.7, SEAM[1] + 1.4, SEAM[2] + 0.1], [SEAM[0] + 0.9, SEAM[1] - 0.5, SEAM[2] + 0.1]], out, 0.6 + 0.5 * g);
  RIVETS.forEach((r0, k) => {
    const u = (t - r0) / 0.45;
    if (u < 0 || u >= 1) return;
    const sx = SEAM[0] + (hh(k, 1) - 0.5) * 1.2, sy = SEAM[1] + (hh(k, 2) - 0.5) * 1.0;
    out.fx.push({ key: "rivet", cw: 200, ch: 200, draw: fxRivet, x: sx + (hh(k, 3) - 0.5) * 2.5 * u, y: sy + 1.2 * u - 2.2 * u * u, z: SEAM[2] + 3.4 * u, w: 0.2, h: 0.2, rot: u * 9 });
    burst(out, t, r0, sx, sy, SEAM[2] + 0.05, 0.5, 4 / FPS);
  });
};
/** burst: people on the sidewalk, frozen in shock as the tank opens */
const burstFolk = (cam: CamInfo, t: number, out: Stage) => {
  const after = t >= TB - LEAD;
  const spots: [number, number][] = [[12, -3], [16, -1.5], [20, -4.2], [24, -2.4], [9, -5.0]];
  spots.forEach(([x0, z], k) => {
    const who = R(60 + k, FOLK[k % 6], `f${k % 6}`);
    if (!after) walker(cam, out, who, x0 + (k % 2 ? 1 : -1) * 0.9 * (t - TB), z, k % 2 ? 1 : -1, 0, 0.9, k === 2 ? "whistle" : "neutral");
    else stand(cam, out, who, x0, 0, z, { expr: "shock", up: k % 2 ? 0.8 : undefined, wave: k % 2 ? undefined : 0.8, look: -1 }, [TB]);
  });
  burst(out, t, TB, 0, 8.5, -13.5, 9, 8 / FPS);
};
/** run: one man running for his life; the wave catches him on "nobody could" */
const runner = (cam: CamInfo, t: number, out: Stage) => {
  const id = SID.run, z = 1.0, t0 = SHOTS[id - 1].a / FPS;
  let x = runnerX(id, t0), caught = false;
  for (let tt = t0; tt <= t + 1e-6; tt += 1 / FPS) {
    if (streetFront(sAt(id, tt)) > x - 2.2) { caught = true; break; }
    x = runnerX(id, tt);
  }
  const who = R(70, FOLK[4], "f4");
  if (!caught) walker(cam, out, who, x, z, 1, 0, 4.2, "shock", { look: -1 });
  else stand(cam, out, who, x, 0, z, { expr: "dazed", up: 0.9, wave: 0.9 }, [], 1, false);
};
/** frost: the flood glittering as it sets; the honey jar on a window sill */
const frost = (cam: CamInfo, t: number, out: Stage) => {
  const sB = sAt(SID.frost, t);
  for (let k = 0; k < 14; k++) {
    const x = 6 + 30 * hh(k, 1), z = -12 + 16 * hh(k, 2), tw = (t * 0.8 + hh(k, 3)) % 1, a = Math.sin(Math.PI * tw);
    if (a < 0.2) continue;
    const y = floodH(x, z, sB) + 0.06;
    out.fx.push({ key: "sparkle", cw: 200, ch: 200, draw: sparkle, x, y, z, w: 0.45 * a, h: 0.45 * a });
  }
  const fr = q(smooth((t - W(144)) / 2.5), 10);
  out.fx.push({ key: `honey${fr}`, cw: 600, ch: 600, draw: (p) => fxHoney(p, fr), x: SILL[0], y: SILL[1] + 0.21 - 0.028, z: SILL[2], w: 0.42, h: 0.42 });
};
/** stuck: residents up to their waists, arms up; firemen and sailors wading in and going nowhere */
const stuck = (cam: CamInfo, t: number, out: Stage) => {
  const sp: [number, number, Expr][] = [[11.2, -1.4, "pained"], [13.4, 0.3, "nervous"], [15.2, -2.2, "shock"], [12.6, -3.4, "dazed"]];
  sp.forEach(([x, z, e], k) => {
    const wob = 0.02 * Math.sin(t * 3 + k);
    stand(cam, out, R(80 + k, FOLK[(k + 1) % 6], `f${(k + 1) % 6}`), x + wob, 0, z, { expr: e, up: k % 2 ? 1 : 0.6, wave: k === 1 ? undefined : q(0.6 + 0.4 * Math.sin(t * 5 + k), 10) }, [], 1, false);
  });
  const rs: [number, number, Outfit, string][] = [[58.2, -0.4, FIREMAN, "fire"], [60.1, 0.9, SAILOR, "sail"], [62.3, -1.1, FIREMAN, "fire"], [64, 0.4, SAILOR, "sail"]];
  rs.forEach(([x, z, o, key], k) => {
    const strain = q(0.5 + 0.5 * Math.sin(t * 2.2 + k * 1.3), 10); // pulling a leg out, getting nowhere
    out.places.push(person(cam, R(90 + k, o, key), x, 0, z, { side: false, mirror: false },
      { mode: "stroll", phase: q(0.25 * strain, 40), expr: k % 2 ? "pained" : "stern", tilt: (strain - 0.5) * 8, blink: lidAt(t, 90 + k) }, {}));
  });
};
/** company: the man from the company points away from the tank (anarchists!) */
const company = (cam: CamInfo, t: number, out: Stage) =>
  stand(cam, out, R(100, SUIT, "suit"), -21.2, 0, -17.2, { expr: "nervous", point: q(smooth((t - W(177) + 0.2) / 0.3), 10), facing: -1, look: -1 });
/** court: the judge points at the tank */
const court = (cam: CamInfo, t: number, out: Stage) =>
  stand(cam, out, R(101, JUDGE, "judge"), -10.6, 0, -15.2, { expr: "stern", point: q(smooth((t - W(183) + 0.2) / 0.3), 10), facing: 1 });
/** stamp: the engineer signs and stamps the plan */
const stamp = (cam: CamInfo, t: number, out: Stage) => {
  const th = W(193) - LEAD, n = (t - th) * FPS;
  const k = n < -11 ? 0.15 : n < -7 ? 0.15 * (1 - smooth((n + 11) / 4)) : n < 0 ? 0 : n < 10 ? 1 : 1 - 0.85 * smooth((n - 10) / 8);
  stand(cam, out, R(110, ENGINEER, "eng"), TABLE[0] - 0.1, 0, TABLE[2] - 0.7, { expr: t >= th ? "smile_closed" : "stern", prop: ["stamp", q(k, 20)] }, [th]);
  const signed = q(clamp01((t - W(191)) / 0.7), 12), stamped = t >= th ? 1 : 0;
  out.fx.push({ key: `plan${signed}|${stamped}`, cw: 800, ch: 560, draw: (p) => fxPlan(p, stamped, signed), x: TABLE[0], y: 0.99, z: TABLE[2] + 0.05, w: 0.8, h: 0.56, flat: true, tiltX: -0.12 });
  burst(out, t, th, TABLE[0] + 0.1, 1.05, TABLE[2] + 0.1, 0.55, 4 / FPS);
};
/** summer: strollers, a kid with an ice cream, and the sweet smell rising off the street */
const summer = (cam: CamInfo, t: number, out: Stage) => {
  const st: [number, number, number, number][] = [[15, 6.6, 1, 0.8], [21.5, 5.4, -1, 0.7], [11, 5.0, 1, 0.75]];
  st.forEach(([x0, z, d, v], k) => walker(cam, out, R(120 + k, FOLK[(k + 3) % 6], `f${(k + 3) % 6}`), x0 + d * v * (t - W(200)), z, d, 0, v, k === 1 ? "smile_closed" : "smile"));
  const lick = (t * 0.7) % 1 < 0.45;
  out.places.push(person(cam, R(125, KID, "kid"), 17.5, 0, 6.8, { side: false, mirror: false },
    { mode: "stand", prop: "icecream", expr: lick ? "lick" : "smile_closed", blink: lidAt(t, 125) }, {}, 0.72));
  blob(out, 17.5, 0, 6.8, 0.72);
  [[16.2, 3.6], [19.4, 2.4], [13.5, 1.8]].forEach(([x, z], k) => {
    const u = q(((t * 0.35 + k * 0.33) % 1), 20);
    out.fx.push({ key: `smell${u}`, cw: 400, ch: 600, draw: (p) => fxSmell(p, u), x, y: 0.55 + 0.25 * u, z, w: 0.5, h: 0.75 });
  });
};

/** everything with a face in shot `id` at time t */
export const stage = (id: number, t: number, cam: CamInfo): Stage => {
  const out: Stage = { places: [], fx: [] };
  const s = SHOTS[id - 1];
  LNAME = s.light; T0 = t;
  findSun(cam, SUN);
  switch (s.set) {
    case "hook": hookRun(cam, t, out); spray(cam, t, out, sAt(id, t)); break;
    case "est": estWorkers(cam, t, out); break;
    case "build": buildCrew(cam, t, out); break;
    case "paint": painter(cam, t, out); break;
    case "cold": neighbour(cam, t, out, false); break;
    case "mild": neighbour(cam, t, out, true); break;
    case "groan": groanFx(cam, t, out); break;
    case "burst": burstFolk(cam, t, out); break;
    case "run": runner(cam, t, out); spray(cam, t, out, sAt(id, t)); break;
    case "frost": frost(cam, t, out); break;
    case "stuck": stuck(cam, t, out); break;
    case "company": company(cam, t, out); break;
    case "court": court(cam, t, out); break;
    case "stamp": stamp(cam, t, out); break;
    case "summer": summer(cam, t, out); break;
    default: break;
  }
  return out;
};

export const creakFx = (t: number, pts: V3[], out: Stage, size = 0.8) =>
  pts.forEach(([x, y, z], i) => {
    const u = q((t * 1.3 + i * 0.37) % 1, 30);
    out.fx.push({ key: `creak${u}`, cw: 300, ch: 300, draw: (p) => fxCreak(p, u), x, y, z, w: size, h: size, rot: i * 0.6 - 0.6 });
  });
export { FPS };
