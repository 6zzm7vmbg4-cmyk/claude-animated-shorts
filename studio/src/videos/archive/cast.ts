// Our cast as lit flat sprites in the 3D world. Each frame every character asks for a drawing (a key + a draw call);
// the pool keeps one canvas per distinct drawing, so soldiers marching in step share canvases (7 head shapes x 4
// outfits). Characters are yaw-only billboards shaded by cardShade() (scene tint, bright floor, side gradient toward
// the sun, painted crescent in the drawing); standing ones get a soft multiply contact blob. Effects are unlit cards.
// Cards, effects and blobs live on the NOINK layer so the world ink pass never outlines their quads.
import * as THREE from "three";
import {
  Pen, bodyFront, bodySide, KID, fxBurst, fxCreak, fxShadow, fxContact, fxPuff, Outfit, Expr, FrontOpts, SideOpts,
  builder, MANAGER, ARCHIVIST, RESTORER, COVERALL, FIREFIGHTER, VOLUNTEER, JUDGE, folk2009, fxPage, fxCharter, fxCandle, fxFlowers,
  fxPack, fxBox, fxFrost, fxTorn,
} from "./toon";
import {
  FPS, SHOTS, SID, V3, W, CT, ARCH, INT, DESK, BEACH, FREEZER, WATER_Y, CHARTER, sAt, rubbleH, crackAt, castleDrop, waveAt, smooth, clamp01,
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
const FOLK = [0, 1, 2, 3, 4, 5].map((v) => folk2009(v));
const WORK = [0, 1, 2, 3].map((v) => builder(v));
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
const card = (out: Stage, key: string, cw: number, ch: number, draw: (p: Pen) => void, x: number, y: number, z: number, w: number, h: number, extra: Partial<FxPlace> = {}) =>
  out.fx.push({ key, cw, ch, draw, x, y, z, w, h, ...extra });

// ---- dust: puffs billowing out of the funnel (s = seconds after the fall) ----
const DUST: V3[] = [[-6, 3, 9], [0, 4, 7], [6, 3, 9], [12, 4, 10], [18, 3, 11], [-3, 6, 14], [4, 7, 15], [14, 6, 16], [8, 2, 4.5], [-2, 2, 4.5], [20, 2, 6]];
const dust = (out: Stage, s: number, k = 1, settle = false) => {
  if (s < 0.25) return;
  DUST.forEach(([x, y, z], i) => {
    for (let n = 0; n < 2; n++) {
      const life = settle ? 9 : 4.5, age = settle ? ((s * 0.35 + i * 0.37 + n * 0.5) % 1) * life : s - 0.25 - 0.08 * i - n * 0.9;
      if (age < 0 || age > life) continue;
      const u = q(age / life, 30), sz = (settle ? 9 : 4 + 12 * Math.sqrt(age / life)) * k;
      card(out, `puff${u}`, 300, 300, (p) => fxPuff(p, u), x + (hh(i, n) - 0.5) * 3 + age * 0.6, y + age * (settle ? 0.6 : 1.4), z - age * 0.8, sz, sz, { soft: true });
    }
  });
};
/** pages blown up out of the collapse */
const pages = (out: Stage, s: number, n = 14) => {
  if (s < 0.4) return;
  for (let k = 0; k < n; k++) {
    const age = s - 0.4 - 0.12 * k;
    if (age < 0) continue;
    const x = -6 + 24 * hh(k, 1) + age * (hh(k, 2) - 0.5) * 3, y = 4 + 10 * hh(k, 3) + age * 2.2 - 0.25 * age * age, z = 6 + 6 * hh(k, 4) - age * 1.2;
    if (y < 0.2) continue;
    const u = q((age * 0.9 + hh(k, 5)) % 1, 12);
    card(out, `page${u}`, 400, 300, (p) => fxPage(p, u), x, y, z, 0.6, 0.45, { rot: age * 2 + k });
  }
};

// ---- the scenes ----
/** hook / fall: people across the street frozen in shock; dust and pages */
const watchers = (cam: CamInfo, t: number, out: Stage, s: number) => {
  const spots: [number, number][] = [[-10, -10.6], [-6.4, -11.2], [24, -10.4], [27.5, -11], [30.5, -10.6]];
  spots.forEach(([x, z], k) => {
    const who = R(10 + k, FOLK[k % 6], `f${k % 6}`);
    if (s < 0.1) stand(cam, out, who, x, 0.1, z, { expr: k === 2 ? "nervous" : "neutral", look: 1, facing: k % 2 ? 1 : -1 });
    else stand(cam, out, who, x, 0.1, z, { expr: "shock", up: k % 2 ? 0.8 : undefined, wave: k % 2 ? undefined : 0.7 }, [CT]);
  });
};
/** est: an archivist in the stacks with a box */
const stacks = (cam: CamInfo, t: number, out: Stage) => {
  const z = INT[2] - 1.8 + 0.5 * (t - W(23));
  walker(cam, out, R(20, ARCHIVIST, "arch"), INT[0] + 0.2, z, 0, 1, 0.5, "smile");
  card(out, "box", 300, 260, fxBox, INT[0] + 0.2, 1.05, z - 0.25, 0.42, 0.36);
};
/** pit: workers on the edge, one pointing down */
const pitCrew = (cam: CamInfo, t: number, out: Stage) => {
  stand(cam, out, R(30, WORK[0], "b0"), -1.5, 0.04, -5.9, { expr: "neutral", point: 0.8, facing: 1 });
  stand(cam, out, R(31, WORK[1], "b1"), 3.5, 0.04, -6.0, { expr: "smile", facing: -1 });
  stand(cam, out, R(32, WORK[2], "b2"), 10.5, 0.04, -5.8, { expr: "whistle" });
  // down in the pit
  stand(cam, out, R(33, WORK[3], "b3"), 6, -27, 0.5, { expr: "neutral", prop: ["hammer", q(0.5 + 0.5 * Math.sin(t * 7), 10)] }, [], 1, false);
  stand(cam, out, R(34, WORK[0], "b0"), 13, -27, -1.5, { expr: "neutral", look: 1 }, [], 1, false);
};
/** warn: the worker hears the cracking and shouts; people stream out of the archive */
const warn = (cam: CamInfo, t: number, out: Stage) => {
  const k = crackAt(t), shout = t >= W(72) - LEAD;
  stand(cam, out, R(40, WORK[1], "b1"), -3.2, 0.1, 5.4, { expr: shout ? "shock" : k > 0 ? "nervous" : "neutral", wave: shout ? q(0.6 + 0.4 * Math.sin(t * 14), 10) : undefined, look: shout ? 1 : -1, facing: 1 }, [W(70), W(72)]);
  if (k > 0) creakFx(t, [[-6, 6.5, 7.9], [4.5, 9.5, 7.9], [7.5, 4.6, 7.9]], out, 0.9 + 0.4 * k);
  // the people coming out of the door (x = 0) and hurrying east along the sidewalk
  const t0 = W(72) - 0.2;
  if (t > t0) for (let n = 0; n < 6; n++) {
    const tt = t - t0 - 0.45 * n;
    if (tt < 0) continue;
    const exitZ = Math.min(6.6, 7.9 - 1.6 * tt), x = tt < 0.8 ? 0.3 * n % 1 : 2.6 * (tt - 0.8);
    const o = n % 3 === 0 ? ARCHIVIST : FOLK[(n + 1) % 6];
    walker(cam, out, R(41 + n, o, n % 3 === 0 ? "arch" : `f${(n + 1) % 6}`), x + (n % 2) * 0.4, exitZ - (n % 2) * 0.5, tt < 0.8 ? 0 : 1, tt < 0.8 ? -1 : 0, 2.6, n % 2 ? "nervous" : "shock", {}, 0.1);
  }
};
/** mourn: candles and white flowers at the fence */
const candles = (cam: CamInfo, t: number, out: Stage) => {
  const pts: [number, number][] = [[14.6, -6.0], [15.0, -5.9], [15.5, -6.05], [16.0, -5.95], [15.25, -6.2], [16.4, -6.1]];
  pts.forEach(([x, z], k) => {
    const fl = q(0.5 + 0.5 * Math.sin(t * 9 + k * 2), 6);
    if (k === 2 || k === 5) card(out, "flowers", 300, 400, fxFlowers, x, 0.24, z + 0.05, 0.26, 0.35);
    else card(out, `candle${fl}`, 300, 400, (p) => fxCandle(p, fl), x, 0.13, z, 0.16, 0.22);
  });
};
/** sand: the kid with the bucket beside the castle */
const beachKid = (cam: CamInfo, t: number, out: Stage) => {
  const d = castleDrop(t), w = waveAt(t);
  const expr: Expr = d > 0.05 ? "shock" : w > 0.3 ? "nervous" : "smile";
  out.places.push(person(cam, R(50, KID, "kid"), BEACH[0] + 0.62, 0, BEACH[2] + 0.35, { side: false, mirror: false },
    { mode: "stand", expr, up: d > 0.05 ? 0.7 : undefined, look: -1, blink: lidAt(t, 50, [W(125)]) }, {}, 0.72));
  blob(out, BEACH[0] + 0.62, 0, BEACH[2] + 0.35, 0.72);
  if (d > 0) { const u = q(clamp01((t - W(125)) / 0.7), 20); if (u < 1) card(out, `puff${u}`, 300, 300, (p) => fxPuff(p, u), BEACH[0], 0.12, BEACH[2] + 0.25, 0.9, 0.9, { soft: true }); }
};
/** ww2: the charter lying in the rubble */
const charter = (cam: CamInfo, t: number, out: Stage) => {
  const y = rubbleH(CHARTER[0], CHARTER[2]);
  card(out, "charter", 600, 600, fxCharter, CHARTER[0], y + 0.33, CHARTER[2], 0.62, 0.62, { rot: 0.12 });
  for (let k = 0; k < 4; k++) { const x = CHARTER[0] - 0.9 + 0.6 * k, z = CHARTER[2] + 0.4 + 0.3 * (k % 2); card(out, "page0", 400, 300, (p) => fxPage(p, 0), x, rubbleH(x, z) + 0.15, z, 0.4, 0.3, { rot: k * 0.8 }); }
};
/** dig: rescuers passing archive boxes along a chain on the rubble; then one wading in the pit water */
const dig = (cam: CamInfo, t: number, out: Stage, water: boolean) => {
  if (!water) {
    const chain: [number, number, Outfit, string][] = [[2, 9, FIREFIGHTER, "ff"], [4, 7.6, VOLUNTEER, "vol"], [6, 6.4, ARCHIVIST, "arch"], [8, 5.6, FIREFIGHTER, "ff"], [10, 6.8, VOLUNTEER, "vol"]];
    chain.forEach(([x, z, o, key], k) => {
      const y = Math.max(-0.3, rubbleH(x, z));
      stand(cam, out, R(60 + k, o, key), x, y, z, { expr: k % 2 ? "stern" : "neutral", up: q(0.45 + 0.35 * Math.sin(t * 3 + k * 1.6), 10), facing: k % 2 ? 1 : -1 }, [], 1, false);
      const ph = (t * 0.75 + k * 0.2) % 1;
      card(out, "box", 300, 260, fxBox, x + 0.9 * ph, y + 1.75, z - 0.2, 0.42, 0.36);
    });
    pages(out, 2.5, 0);
  } else {
    stand(cam, out, R(70, FIREFIGHTER, "ff"), -4.6, WATER_Y - 0.9, -0.6, { expr: "stern", up: q(0.5 + 0.3 * Math.sin(t * 2), 10) }, [], 1, false);
    card(out, "page0", 400, 300, (p) => fxPage(p, 0), -4.3, WATER_Y + 1.35, -0.65, 0.5, 0.38, { rot: 0.2 });
    for (let k = 0; k < 6; k++) { const x = -7 + 1.6 * k, z = -3 + 1.0 * (k % 3); card(out, "page0", 400, 300, (p) => fxPage(p, 0), x, WATER_Y + 0.03, z, 0.45, 0.34, { flat: true, rot: k }); }
    stand(cam, out, R(71, VOLUNTEER, "vol"), -9.0, 0.05, -5.9, { expr: "nervous", point: 0.7, facing: 1 });
  }
};
/** freeze: a worker in a white suit carries a wrapped pack into the freezer; cold breath from the door */
const freeze = (cam: CamInfo, t: number, out: Stage) => {
  const [fx, , fz] = FREEZER, u = ((t - W(150)) * 0.45) % 1;
  walker(cam, out, R(80, COVERALL, "cov"), fx + 6.2 - 2.4 * u, fz - 0.9, -1, 0, 0.9, "neutral");
  card(out, "pack", 300, 240, fxPack, fx + 6.2 - 2.4 * u - 0.25, 1.15, fz - 1.15, 0.5, 0.4);
  for (let k = 0; k < 3; k++) { const v = q(((t * 0.5 + k / 3) % 1), 20); card(out, `frost${v}`, 300, 300, (p) => fxFrost(p, v), fx + 3.3 + 0.8 * v, 0.8 + 0.9 * k * 0.4 + 0.5 * v, fz - 0.4 + 0.3 * k, 1.5, 1.5, { soft: true }); }
  for (let k = 0; k < 4; k++) card(out, "pack", 300, 240, fxPack, fx + 2.6, 0.35 + 0.45 * k, fz + 0.5 - 0.2 * (k % 2), 0.55, 0.44);
  stand(cam, out, R(81, COVERALL, "cov"), fx + 3.7, 0, fz - 1.9, { expr: "smile", facing: -1 });
};
/** restore / finale: the restorer at her table with a torn page coming together */
const restorer = (cam: CamInfo, t: number, out: Stage, k: number) => {
  stand(cam, out, R(90, RESTORER, "rest"), DESK[0] + 0.15, 0, DESK[2] + 0.75, { expr: "smile_closed", prop: ["brush", q(0.5 + 0.5 * Math.sin(t * 5), 12)] });
  card(out, `torn${q(k, 30)}`, 500, 380, (p) => fxTorn(p, k), DESK[0], 0.935, DESK[2] - 0.05, 0.62, 0.47, { flat: true });
  card(out, "pack", 300, 240, fxPack, DESK[0] - 0.7, 0.935, DESK[2] + 0.2, 0.36, 0.29, { flat: true, rot: 0.3 });
};
/** court: the judge at the pit points at the archive-side wall */
const court = (cam: CamInfo, t: number, out: Stage) =>
  stand(cam, out, R(100, JUDGE, "judge"), -8.6, 0.05, -0.4 - 5.2, { expr: "stern", point: q(smooth((t - W(167) + 0.2) / 0.3), 10), facing: 1 });
/** pay: the builders' managers at the site office */
const pay = (cam: CamInfo, t: number, out: Stage) => {
  stand(cam, out, R(110, MANAGER, "mgr"), 34.2, 0.1, -7.4, { expr: "nervous", facing: -1 }, [W(174)]);
  stand(cam, out, R(111, { ...MANAGER, moustache: "#3a2a1e" }, "mgr2"), 35.6, 0.1, -8.0, { expr: "pained", facing: -1 });
};

/** everything with a face in shot `id` at time t */
export const stage = (id: number, t: number, cam: CamInfo): Stage => {
  const out: Stage = { places: [], fx: [] };
  const s = SHOTS[id - 1];
  LNAME = s.light; T0 = t;
  findSun(cam, SUN);
  const sB = sAt(id, t);
  switch (s.set) {
    case "hook": watchers(cam, t, out, sB); dust(out, sB); pages(out, sB); break;
    case "est": if (t >= W(23) - 0.1) stacks(cam, t, out); break;
    case "pit": pitCrew(cam, t, out); break;
    case "warn": warn(cam, t, out); break;
    case "fall": watchers(cam, t, out, sB); dust(out, sB); pages(out, sB); break;
    case "mourn": dust(out, 6, 0.8, true); candles(cam, t, out); break;
    case "sand": beachKid(cam, t, out); break;
    case "ww2": charter(cam, t, out); break;
    case "dig": dig(cam, t, out, t >= W(146) - 0.1); break;
    case "freeze": freeze(cam, t, out); break;
    case "restore": restorer(cam, t, out, 0.2); break;
    case "court": court(cam, t, out); break;
    case "pay": pay(cam, t, out); break;
    case "finale": restorer(cam, t, out, smooth((t - W(188)) / 4)); break;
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
