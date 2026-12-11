// Our cast as lit flat sprites in the 3D world. Each frame every character asks for a drawing (a key + a draw call);
// the pool keeps one canvas per distinct drawing, so soldiers marching in step share canvases (7 head shapes x 4
// outfits). Characters are yaw-only billboards shaded by cardShade() (scene tint, bright floor, side gradient toward
// the sun, painted crescent in the drawing); standing ones get a soft multiply contact blob. Effects are unlit cards.
// Cards, effects and blobs live on the NOINK layer so the world ink pass never outlines their quads.
import * as THREE from "three";
import * as THREE_ from "three";
import {
  Pen, bodyFront, bodySide, fxBurst, fxCreak, fxShadow, fxContact, Outfit, Expr, FrontOpts, SideOpts,
  mason, PRIEST, PRIEST2, PRUSSIAN, folk1816, READER, SCHOLAR, SCHOLAR2, CARPENTER, fxShrine, fxBook, fxPlanHalf, fxSouvenir, fxFlag, fxBird, fxSplinters, fxPuff,
} from "./toon";
import {
  FPS, SHOTS, SID, V3, W, TOP, BENCH, ATTIC, PARIS, JIB_GROUND, towerAt, smooth, clamp01,
} from "./story";
import type { Crane } from "./cathedral";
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
const FOLK = [0, 1, 2, 3, 4, 5].map((v) => folk1816(v));
const MASON = [0, 1, 2, 3].map((v) => mason(v));
const CARP = [0, 1].map((v) => CARPENTER(v));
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

// ---- the scenes ----
const T3 = new THREE_.Vector3();
/** 1248: masons at the choir footings, two priests carrying the shrine of the Three Kings past them */
const found = (cam: CamInfo, t: number, out: Stage) => {
  const ms: [number, number, number][] = [[105.5, 24.2, 0], [109.5, 23.6, 1], [112.5, 25.2, 2]];
  ms.forEach(([x, z, k]) => {
    const ph = (t * 2.2 + k * 0.41) % 1, kk = ph < 0.25 ? smooth(ph / 0.25) : 1 - smooth((ph - 0.25) / 0.6);
    stand(cam, out, R(10 + k, MASON[k], `m${k}`), x, 0, z, { expr: k === 1 ? "whistle" : "stern", prop: ["mallet", q(kk, 20)], facing: k === 2 ? -1 : 1 });
  });
  const x = 98.6 + 0.8 * (t - W(19)), z = 27.6;
  walker(cam, out, R(15, PRIEST, "priest"), x + 1.35, z, 1, 0, 0.8, "smile_closed");
  walker(cam, out, R(16, PRIEST2, "priest2"), x - 1.35, z, 1, 0, 0.8, "neutral");
  out.fx.push({ key: "shrine", cw: 600, ch: 400, draw: fxShrine, x, y: 1.0 + 0.02 * Math.sin(t * 8), z: z + 0.08, w: 1.65, h: 1.1 });
};
/** the climb: a man walking the treadwheel, masons on top guiding the stone */
const climb = (cam: CamInfo, t: number, out: Stage, crane?: Crane) => {
  const id = SID.climb, y = towerAt(id, t);
  if (crane) {
    crane.wheel.getWorldPosition(T3);
    const who = R(20, MASON[3], "m3");
    out.places.push(person(cam, who, T3.x, T3.y - 2.25, T3.z, { side: true, mirror: false }, {}, { mode: "march", phase: q((t * 0.9) % 1, 60), expr: "pained", blink: lidAt(t, 20), stomp: 0.5, stride: 0.8 }, 0.9));
  }
  stand(cam, out, R(21, MASON[0], "m0"), 7.2, y, 24.5, { expr: "neutral", wave: q(Math.sin(t * 3), 10), facing: -1 }, [], 1, false);
  stand(cam, out, R(22, MASON[1], "m1"), 9.6, y, 27.2, { expr: "whistle", facing: -1 }, [], 1, false);
};
/** c. 1473: the masons stop work and leave the tower top */
const stop = (cam: CamInfo, t: number, out: Stage) => {
  const t0 = W(52) - LEAD;
  const sp: [number, number][] = [[13.4, 25.6], [10.6, 26.6], [8.4, 24.8]];
  sp.forEach(([x, z], k) => {
    const who = R(30 + k, MASON[k], `m${k}`);
    if (t < t0) {
      const ph = (t * 2.2 + k * 0.37) % 1, kk = ph < 0.25 ? smooth(ph / 0.25) : 1 - smooth((ph - 0.25) / 0.6);
      stand(cam, out, who, x, TOP, z, { expr: "stern", prop: ["hammer", q(kk, 20)], facing: k === 1 ? 1 : -1 }, [], 1, false);
    } else if (t < t0 + 0.6 + k * 0.2) stand(cam, out, who, x, TOP, z, { expr: k === 1 ? "dazed" : "neutral", prop: ["hammer", 0] }, [t0], 1, false);
    else walker(cam, out, who, x - 1.1 * (t - t0 - 0.6 - k * 0.2), z - 0.6 * (t - t0 - 0.6 - k * 0.2), -1, -0.5, 1.1, "neutral", {}, TOP);
  });
};
/** birds around the idle crane (the centuries) */
const birds = (t: number, out: Stage, n = 5) => {
  for (let k = 0; k < n; k++) {
    const a = t * (0.5 + 0.1 * k) + k * 1.3, r = 8 + 2.5 * k;
    const flap = q(0.5 + 0.5 * Math.sin(t * 12 + k), 4);
    out.fx.push({ key: `bird${flap}`, cw: 200, ch: 120, draw: (p) => fxBird(p, flap), x: 6 + r * Math.cos(a), y: TOP + 12 + 2 * Math.sin(a * 1.7), z: 22 + r * Math.sin(a), w: 0.9, h: 0.54 });
  }
};
/** 1816: the Prussian inspector pokes the jib's foot; the wood gives */
const inspect = (cam: CamInfo, t: number, out: Stage, crane?: Crane) => {
  const tr = W(81) - LEAD, n = (t - tr) * FPS;
  const k = n < -10 ? 0.6 + 0.4 * Math.sin(t * 7) : n < 0 ? 1 - smooth((n + 10) / 10) : n < 6 ? 1 : 0.3;
  stand(cam, out, R(40, PRUSSIAN, "pru"), 8.0, TOP, 25.0, { expr: t >= tr ? "shock" : "stern", prop: ["hammer", q(clamp01(k), 20)], facing: -1 }, [tr], 1, false);
  stand(cam, out, R(41, CARP[1], "c1"), 6.3, TOP, 24.4, { expr: t >= tr ? "nervous" : "neutral", look: 1, facing: 1 }, [tr], 1, false);
  T3.set(9.2, TOP + 1.5, 22.6);
  if (t >= tr && t < tr + 0.8) {
    const u = q((t - tr) / 0.8, 24);
    out.fx.push({ key: `spl${u}`, cw: 300, ch: 300, draw: (p) => fxSplinters(p, u), x: T3.x, y: T3.y + 0.3, z: T3.z + 0.3, w: 1.6, h: 1.6 });
  }
  if (t >= tr - 0.6) { creakFx(t, [[T3.x + 1.2, T3.y + 1.0, T3.z + 0.6], [T3.x - 0.6, T3.y - 0.8, T3.z + 0.8]], out, 0.8); }
};
/** jib coming down: townspeople far below in the square, looking up */
const looking = (cam: CamInfo, t: number, out: Stage) => {
  const sp: [number, number][] = [[-22, 22], [-18, 30], [-25, 36], [-12, 40], [-30, 26], [-8, 46]];
  sp.forEach(([x, z], k) => stand(cam, out, R(50 + k, FOLK[k % 6], `f${k % 6}`), x, 0, z, { expr: "shock", up: k % 2 ? 0.7 : undefined, look: 1 }));
};
/** luckily: the jib lying in the square, two men next to it, relieved */
const lucky = (cam: CamInfo, t: number, out: Stage) => {
  stand(cam, out, R(60, CARP[0], "c0"), JIB_GROUND[0] - 2.5, 0, JIB_GROUND[2] + 3.0, { expr: "relief", wave: q(0.5 + 0.5 * Math.sin(t * 6), 10) }, [W(87)]);
  stand(cam, out, R(61, CARP[1], "c1"), JIB_GROUND[0] + 3.5, 0, JIB_GROUND[2] + 2.4, { expr: "relief_open", facing: -1 }, [W(87)]);
};
/** unluckily: the whole city is furious */
const furious = (cam: CamInfo, t: number, out: Stage) => {
  for (let k = 0; k < 11; k++) {
    const x = -38 + 2.2 * (k % 4) + 0.6 * hh(k, 1), z = 14 + 1.75 * k + 0.5 * hh(k, 2);
    const shake = q(0.5 + 0.5 * Math.sin(t * 9 + k * 1.7), 6);
    stand(cam, out, R(70 + k, FOLK[k % 6], `f${k % 6}`), x, 0, z, k % 3 === 0 ? { expr: "angry", up: 1, wave: shake } : k % 3 === 1 ? { expr: "angry", wave: shake } : { expr: "angry", point: 1, facing: 1 }, [W(91)]);
  }
};
/** the reader on her bench: book open (bookmark scene), closed with the bookmark coming out (the end) */
const reader = (cam: CamInfo, t: number, out: Stage, end: boolean) => {
  const [x, , z] = BENCH;
  stand(cam, out, R(90, READER, "reader"), x, 0.02, z, { mode: "sit", expr: end ? (t > W(183) ? "smile_closed" : "smile") : "neutral", look: end ? 0 : 1 }, [], 1, false);
  const outK = end ? q(smooth((t - W(184) + 0.25) / 0.5), 12) : 0;
  out.fx.push({ key: `book${end ? 0 : 1}|${outK}`, cw: 400, ch: 300, draw: (p) => fxBook(p, !end, outK), x: x + 0.05, y: 0.6, z: z + 0.35, w: 0.42, h: 0.315 });
  blob(out, x, 0, z, 1.1, 0.6);
};
/** the plans: Darmstadt attic (left half), Paris (right half; the left half flies in and joins it) */
const attic = (cam: CamInfo, t: number, out: Stage) => {
  const [x, , z] = ATTIC, ta = W(132) - LEAD;
  stand(cam, out, R(95, SCHOLAR, "sch"), x + 0.55, 0, z + 0.5, { expr: t >= ta ? "grin" : "shock", facing: -1 }, [ta]);
  out.fx.push({ key: "planL", cw: 320, ch: 610, draw: (p) => fxPlanHalf(p, false), x: x - 0.12, y: 1.32 + 0.015 * Math.sin(t * 5), z: z + 0.85, w: 0.44, h: 0.84 });
};
const paris = (cam: CamInfo, t: number, out: Stage) => {
  const [x, , z] = PARIS, tj = W(137) - LEAD, u = smooth((t - (tj - 0.5)) / 0.5);
  stand(cam, out, R(96, SCHOLAR2, "sch2"), x - 0.75, 0, z + 0.5, { expr: t >= tj ? "grin" : "smile", facing: 1 }, [tj]);
  out.fx.push({ key: "planR", cw: 320, ch: 610, draw: (p) => fxPlanHalf(p, true), x: x + 0.09, y: 1.32, z: z + 0.85, w: 0.44, h: 0.84 });
  if (u > 0) out.fx.push({ key: "planL", cw: 320, ch: 610, draw: (p) => fxPlanHalf(p, false), x: x + 0.09 - 0.42 - 2.2 * (1 - u), y: 1.32 + 0.6 * (1 - u), z: z + 0.86, w: 0.44, h: 0.84, rot: 0.6 * (1 - u) });
  burst(out, t, tj, x - 0.12, 1.32, z + 0.9, 0.9, 5 / FPS);
};
/** 1842: crowds cheering in the square, masons on the scaffolds */
const restart = (cam: CamInfo, t: number, out: Stage) => {
  for (let k = 0; k < 12; k++) {
    const x = -46 + 3.2 * (k % 4) + hh(k, 3), z = 10 + 3.4 * Math.floor(k / 4) * 2 + 2 * hh(k, 4);
    stand(cam, out, R(100 + k, FOLK[k % 6], `f${k % 6}`), x, 0, z, k % 2 ? { expr: "grin", up: q(0.6 + 0.4 * Math.sin(t * 7 + k), 8) } : { expr: "smile_closed", wave: q(Math.sin(t * 6 + k), 8) });
  }
  for (let k = 0; k < 6; k++) stand(cam, out, R(115 + k, MASON[k % 4], `m${k % 4}`), 30 + 11 * k, 8 + 4 * (k % 3) + 0.12, 24.3, { expr: "whistle", prop: ["hammer", q(0.5 + 0.5 * Math.sin(t * 9 + k), 10)] }, [], 1, false);
};
/** 1868: carpenters taking the crane apart */
const dismantle = (cam: CamInfo, t: number, out: Stage) => {
  [[16.5, 25.0], [7.5, 23.4]].forEach(([x, z], k) => {
    const ph = (t * 2.0 + k * 0.5) % 1, kk = ph < 0.25 ? smooth(ph / 0.25) : 1 - smooth((ph - 0.25) / 0.6);
    stand(cam, out, R(130 + k, CARP[k], `c${k}`), x, TOP, z, { expr: k ? "whistle" : "stern", prop: ["mallet", q(kk, 20)], facing: k ? 1 : -1 }, [], 1, false);
  });
};
/** souvenirs: a citizen shows off his piece of the crane */
const souvenir = (cam: CamInfo, t: number, out: Stage) => {
  stand(cam, out, R(140, FOLK[0], "f0"), -16.2, 0, 41.0, { expr: "grin", facing: 1 });
  stand(cam, out, R(141, FOLK[3], "f3"), -14.4, 0, 40.2, { expr: "smile_closed", facing: -1 });
  out.fx.push({ key: "souvenir", cw: 400, ch: 300, draw: fxSouvenir, x: -15.85, y: 1.22 + 0.01 * Math.sin(t * 4), z: 41.5, w: 0.42, h: 0.315 });
};
/** 1880: the celebration in the square, flags */
const done = (cam: CamInfo, t: number, out: Stage) => {
  for (let k = 0; k < 16; k++) {
    const x = -70 + 4 * (k % 6) + 1.5 * hh(k, 5), z = 4 + 6 * Math.floor(k / 6) * 1.6 + 3 * hh(k, 6) + 20;
    stand(cam, out, R(150 + k, FOLK[k % 6], `f${k % 6}`), x, 0, z, { expr: k % 2 ? "grin" : "smile_closed", up: k % 3 === 0 ? q(0.7 + 0.3 * Math.sin(t * 6 + k), 8) : undefined });
    if (k % 4 === 1) { const u = q((t * 0.8 + k * 0.3) % 1, 12); out.fx.push({ key: `flag${u}`, cw: 200, ch: 400, draw: (p) => fxFlag(p, u), x: x + 0.4, y: 2.1, z, w: 0.8, h: 1.6 }); }
  }
};

/** everything with a face in shot `id` at time t */
export const stage = (id: number, t: number, cam: CamInfo, crane?: Crane): Stage => {
  const out: Stage = { places: [], fx: [] };
  const s = SHOTS[id - 1];
  LNAME = s.light; T0 = t;
  findSun(cam, SUN);
  switch (s.set) {
    case "found": found(cam, t, out); break;
    case "climb": climb(cam, t, out, crane); break;
    case "stop": stop(cam, t, out); break;
    case "years2": birds(t, out); break;
    case "years1": birds(t, out, 3); break;
    case "inspect": inspect(cam, t, out, crane); break;
    case "jibdown": looking(cam, t, out); break;
    case "lucky": lucky(cam, t, out); break;
    case "furious": furious(cam, t, out); break;
    case "bookmark": reader(cam, t, out, false); break;
    case "attic": attic(cam, t, out); break;
    case "paris": paris(cam, t, out); break;
    case "restart": restart(cam, t, out); break;
    case "dismantle": dismantle(cam, t, out); break;
    case "souvenir": souvenir(cam, t, out); break;
    case "done": done(cam, t, out); break;
    case "end": reader(cam, t, out, true); done(cam, t, out); break;
    default: break;
  }
  return out;
};
void fxPuff;

export const creakFx = (t: number, pts: V3[], out: Stage, size = 0.8) =>
  pts.forEach(([x, y, z], i) => {
    const u = q((t * 1.3 + i * 0.37) % 1, 30);
    out.fx.push({ key: `creak${u}`, cw: 300, ch: 300, draw: (p) => fxCreak(p, u), x, y, z, w: size, h: size, rot: i * 0.6 - 0.6 });
  });
export { FPS };
