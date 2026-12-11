// Our cast as lit flat sprites in the 3D world. Each frame every character asks for a drawing (a key + a draw call);
// the pool keeps one canvas per distinct drawing, so soldiers marching in step share canvases (7 head shapes x 4
// outfits). Characters are yaw-only billboards shaded by cardShade() (scene tint, bright floor, side gradient toward
// the sun, painted crescent in the drawing); standing ones get a soft multiply contact blob. Effects are unlit cards.
// Cards, effects and blobs live on the NOINK layer so the world ink pass never outlines their quads.
import * as THREE from "three";
import {
  Pen, bodyFront, bodySide, fxBurst, fxShadow, fxContact, Outfit, Expr, FrontOpts, SideOpts,
  digger, MEREDITH, farmer, emuSide, emuFront, EmuOpts, EmuMode, EmuExpr, fxMuzzle, fxSmoke, fxCase, fxDust, fxFeather, fxLedger, fxPuff,
} from "./toon";
import {
  FPS, SHOTS, SID, V3, W, TABLE, smooth, clamp01, HOOK_EMU, GUN_HOOK, GUN_DAM, FARMERS, truckArriveX, TRUCK_STOP_X, chaseTruckX, CHASE_Z,
  AIM_TRUCK, AIM_EMU, RISE, RISE_H, FIRST_SHOT, homeTruckX, bump, FIRE0, JAM, SHOTS_AT, tankEmuZ, DAM, FENCE_Z,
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

// ---------------- the 1932 cast ----------------
const DIG = [0, 1, 2, 3].map((v) => digger(v));
const FARM = [0, 1, 2].map((v) => farmer(v));
const MER = R(1, MEREDITH, "meredith");

/** an emu at (x, z) heading (dx, dz); side view unless it walks at / away from the lens; drawn at its distance tier */
const emu = (cam: CamInfo, out: Stage, i: number, x: number, z: number, dx: number, dz: number, mode: EmuMode, o: EmuOpts = {}, y = 0, shadow = true, scale = 1) => {
  const tx = cam.pos.x - x, tz = cam.pos.z - z, tl = Math.hypot(tx, tz) || 1, hl = Math.hypot(dx, dz) || 1;
  const c = (tx * dx + tz * dz) / (tl * hl);
  const front = mode === "stand" || mode === "alert" ? o.expr !== undefined && c > 0.5 : c > 0.8;
  const mirror = (dx * cam.right.x + dz * cam.right.z) < 0;
  const d = cam.pos.distanceTo(tmp.set(x, y + 1.3, z)) / scale;
  const [w, h, k] = tier(d);
  const nq = d > 30 ? 8 : d > 12 ? 16 : 40; // coarse phases far away: shared canvases
  const ph = mode === "walk" || mode === "run" ? Math.round(((o.phase ?? 0) % 1) * nq) / nq : 0;
  const blink = o.blink ?? (d < 14 ? lidAt(T0, 300 + i) : 0);
  const light = light2D(cam, !front && mirror);
  const opts: EmuOpts = { ...o, mode, phase: ph, blink, light: d > 30 ? -2.09 : light, seed: (i % 5) + 1 };
  out.places.push({
    key: `${front ? "EF" : "ES"}|${fkey(opts)}`, x, y, z, scale, mirror: !front && mirror,
    draw: (p) => (front ? emuFront(p, opts) : emuSide(p, opts)), size: [w, h, k],
  });
  if (shadow && d < 40) blob(out, x, y, z, 1.25 * scale);
};
/** a walking / running emu: phase from distance travelled (stride 1.1 m walking, 2.6 m running) */
const emuGo = (cam: CamInfo, out: Stage, i: number, x: number, z: number, dx: number, dz: number, v: number, o: EmuOpts = {}, y = 0) => {
  const mode: EmuMode = v > 4 ? "run" : v > 0.05 ? "walk" : "stand";
  emu(cam, out, i, x, z, dx, dz, mode, { ...o, phase: (T0 * v) / (v > 4 ? 2.6 : 1.1) + hh(i, 5) }, y);
};
/** pecking: the head goes down and up on its own clock */
const emuPeck = (cam: CamInfo, out: Stage, i: number, x: number, z: number, dx: number, dz: number, o: EmuOpts = {}) => {
  const c = (T0 * 0.45 + hh(i, 8)) % 1;
  emu(cam, out, i, x, z, dx, dz, c < 0.55 ? "peck" : "stand", { expr: "deadpan", ...o });
};
const muzzle = (out: Stage, t: number, shots: number[], x: number, y: number, z: number, size = 0.7) => {
  for (const s of shots) {
    const n = Math.floor((t - s) * FPS);
    if (n >= 0 && n < 2) out.fx.push({ key: `muzzle${n}`, cw: 500, ch: 500, draw: (p) => fxMuzzle(p, n), x, y, z, w: size * (n ? 0.75 : 1), h: size * (n ? 0.75 : 1), rot: hh(Math.round(s * 97), 2) * 0.6 });
  }
};
const dustAt = (out: Stage, t: number, t0: number, x: number, y: number, z: number, size = 0.9) => {
  const u = (t - t0) / 0.45;
  if (u < 0 || u >= 1) return;
  const uq = q(u, 15);
  out.fx.push({ key: `dust${uq}`, cw: 300, ch: 300, draw: (p) => fxDust(p, uq), x, y: y + size * 0.35, z, w: size, h: size, soft: true });
};
/** truck-local point -> world (the truck faces +x locally; yaw about y as three.js) */
const tpt = (x: number, z: number, yaw: number, lx: number, ly: number, lz: number): V3 =>
  [x + lx * Math.cos(yaw) + lz * Math.sin(yaw), ly, z - lx * Math.sin(yaw) + lz * Math.cos(yaw)];
const AIM_YAW = Math.atan2(-(AIM_EMU[2] - AIM_TRUCK[2]), AIM_EMU[0] - AIM_TRUCK[0]);
/** a seated gunner behind a gun at gp pointing along dir (side view, hands on the gun) */
const gunner = (cam: CamInfo, out: Stage, who: Role, gp: V3, dir: [number, number], expr: Expr, pose = 0, y = 0) => {
  const x = gp[0] - dir[0] * 0.95, z = gp[2] - dir[1] * 0.95;
  const mirror = dir[0] * cam.right.x + dir[1] * cam.right.z < 0;
  out.places.push(person(cam, who, x, y, z, { side: true, mirror }, {}, { mode: "sitgun", expr, pose, blink: lidAt(T0, who.i) }));
};

// ---- the scenes ----
/** hook: the gunner on his crate, the emus standing in the wheat, staring */
const hook = (cam: CamInfo, t: number, out: Stage) => {
  gunner(cam, out, R(2, DIG[0], "d0"), GUN_HOOK, [0, -1], t > W(6) - 0.2 ? "nervous" : "stern", 0.2);
  for (let k = 0; k < 16; k++) { // in the cone the opening lens looks along, north of the fence
    const sd = 13 + 13 * hh(k, 1), l = (hh(k, 2) - 0.5) * 0.42 * sd;
    const x = 5.5 - 0.717 * sd + 0.697 * l, z = 1.2 - 0.697 * sd - 0.717 * l;
    if (z > -8 || Math.hypot(x - HOOK_EMU[0], z - HOOK_EMU[2]) < 2.2) continue;
    if (k % 3) emu(cam, out, k, x, z, cam.pos.x - x, cam.pos.z - z, "stand", { expr: "stare" });
    else emuPeck(cam, out, k, x, z, hh(k, 3) - 0.5, 1);
  }
  emu(cam, out, 99, HOOK_EMU[0], HOOK_EMU[2], cam.pos.x - HOOK_EMU[0], cam.pos.z - HOOK_EMU[2], "stand", { expr: t > W(6) ? "deadpan" : "stare" });
};
/** invade: flocks streaming north out of the scrub, across the road, into the wheat */
const invade = (cam: CamInfo, t: number, out: Stage) => {
  const t0 = SHOTS[SID.invade - 1].a / FPS;
  for (let k = 0; k < 170; k++) {
    const x0 = -70 + 150 * hh(k, 1) + 8 * Math.sin(k), z0 = 30 + 70 * hh(k, 2), v = 1.4 + 0.9 * hh(k, 3);
    const z = z0 - v * (t - t0) - 26, x = x0 + 0.25 * v * (t - t0) * (hh(k, 4) - 0.5);
    if (z < -60) continue;
    if (z < -12 && hh(k, 6) < 0.5) emuPeck(cam, out, k, x, z, 0.3, -1);
    else emuGo(cam, out, k, x, z, (hh(k, 4) - 0.5) * 0.25, -1, v);
  }
};
/** fence: emus stepping through the flattened fence into the wheat */
const fence = (cam: CamInfo, t: number, out: Stage) => {
  const t0 = SHOTS[SID.fence - 1].a / FPS;
  for (let k = 0; k < 9; k++) { // through both ends of the gap, leaving the falling post in the middle clear
    const x = (k % 2 ? -12.6 : -7.6) + 0.6 * hh(k, 1), v = 1.1 + 0.4 * hh(k, 2), z = -5.2 + 1.5 * hh(k, 3) - v * (t - t0) - k * 1.1;
    emuGo(cam, out, 10 + k, x, z, (hh(k, 4) - 0.5) * 0.3, -1, v);
  }
  for (let k = 0; k < 14; k++) emuPeck(cam, out, 30 + k, -22 + 26 * hh(k, 7), -10 - 14 * hh(k, 8), hh(k, 9) - 0.5, 0.4);
};
/** farmers: three ex-soldier farmers in the gap; the veteran raises a fist on "machine guns" */
const farmers = (cam: CamInfo, t: number, out: Stage) => {
  const fist = t > W(49) - 0.1;
  stand(cam, out, R(5, FARM[0], "fa0"), ...FARMERS[0], { expr: t > W(39) ? "stern" : "nervous", up: fist ? q(0.6 + 0.3 * Math.sin(t * 16), 10) : undefined, look: 0 }, [W(39), W(49) - 0.1]);
  stand(cam, out, R(6, FARM[1], "fa1"), ...FARMERS[1], { expr: "pained", facing: 1, look: 1 });
  stand(cam, out, R(7, FARM[2], "fa2"), ...FARMERS[2], { expr: "nervous", facing: -1, look: -1 });
  for (let k = 0; k < 10; k++) {
    const sx = k % 2 ? -1 : 1, x = -10 + sx * (3.2 + 6 * hh(k, 1)), z = -8 - 12 * hh(k, 2);
    emuPeck(cam, out, 40 + k, x, z, hh(k, 3) - 0.5, 1);
  }
};
/** arrive: the truck pulls up; the major stands on the tray among the crates */
const arrive = (cam: CamInfo, t: number, out: Stage, stop = false) => {
  const x = stop ? TRUCK_STOP_X : truckArriveX(t), yaw = Math.PI;
  const [mx, , mz] = tpt(x, 1.3, yaw, -1.75, 0, stop ? 0.62 : -0.45);
  if (stop) return; // the crates and guns alone
  stand(cam, out, MER, mx, 1.14, mz, { expr: "stern", look: -1, facing: -1 }, [], 1, false);
  const [gx, , gz] = tpt(x, 1.3, yaw, -2.45, 0, 0.5);
  out.places.push(person(cam, R(3, DIG[1], "d1"), gx, 1.14, gz, { side: false, mirror: false }, { mode: "sit", expr: "neutral", blink: lidAt(T0, 3) }, {}));
  if (!stop) FARMERS.forEach(([fx2, , fz2], k) => stand(cam, out, R(5 + k, FARM[k], `fa${k}`), fx2, 0, fz2 + 1.2, { expr: k ? "nervous" : "smile", look: 1, facing: 1 }));
};
/** ambush: the gunner at the dam, the major watching, a thousand emus walking in; fire, then the jam */
const ambush = (cam: CamInfo, t: number, out: Stage) => {
  const dir: [number, number] = [0.958, -0.287];
  const jammed = t >= JAM - 2 / FPS;
  gunner(cam, out, R(2, DIG[0], "d0"), GUN_DAM, dir, jammed ? "shock" : t > FIRE0 - 0.1 ? "stern" : "neutral", 0.3, GUN_DAM[1]);
  stand(cam, out, MER, GUN_DAM[0] - 2.1, GUN_DAM[1], GUN_DAM[2] + 1.0, { expr: jammed ? "dazed" : "stern", facing: 1, look: 1 }, [JAM]);
  const muz = [GUN_DAM[0] + dir[0] * 0.95, GUN_DAM[1] + 0.98, GUN_DAM[2] + dir[1] * 0.95] as V3;
  muzzle(out, t, SHOTS_AT, ...muz, 0.75);
  SHOTS_AT.forEach((s0, k) => { // cases flicking out to the side, dust spurts among the emus
    const u = (t - s0) / 0.4;
    if (u >= 0 && u < 1) out.fx.push({ key: "case", cw: 120, ch: 120, draw: fxCase, x: GUN_DAM[0] - 0.1 - 0.5 * u, y: GUN_DAM[1] + 1.05 + 0.6 * u - 1.2 * u * u, z: GUN_DAM[2] + 0.6 * u, w: 0.12, h: 0.12, rot: u * 12 });
    dustAt(out, t, s0 + 0.12, 78 + 14 * hh(k, 31), 0, 8 + 14 * hh(k, 32), 1.4);
  });
  if (jammed) { const u = q(clamp01((t - JAM) / 1.3), 20); out.fx.push({ key: `smoke${u}`, cw: 300, ch: 300, draw: (p) => fxSmoke(p, u), x: muz[0] - 0.6, y: muz[1] + 0.25 + 0.4 * u, z: muz[2], w: 0.9, h: 0.9, soft: true }); }
  const t0 = SHOTS[SID.ambush - 1].a / FPS, scatter = FIRE0 + 0.5;
  for (let k = 0; k < 110; k++) {
    const x0 = 80 + 34 * hh(k, 1), z0 = -10 + 30 * hh(k, 2), v = 0.9 + 0.5 * hh(k, 3);
    const tx = DAM[0] + 4, tz = DAM[2] - 2, dx = tx - x0, dz = tz - z0, L = Math.hypot(dx, dz);
    const walk = Math.min(t, scatter) - t0 + 3;
    let x = x0 + (dx / L) * v * walk, z = z0 + (dz / L) * v * walk;
    if (t < scatter) { emuGo(cam, out, 200 + k, x, z, dx, dz, v, { expr: "deadpan" }); continue; }
    const a = hh(k, 9) * 6.283, rv = 9 + 4 * hh(k, 10), ts = t - scatter - 0.25 * hh(k, 11);
    if (ts < 0) { emu(cam, out, 200 + k, x, z, dx, dz, "alert", { expr: "alarm" }); continue; }
    const ax = Math.cos(a) * 0.6 + 0.6, az = Math.sin(a); // away from the gun, mostly east
    x += ax * rv * ts; z += az * rv * ts;
    emuGo(cam, out, 200 + k, x, z, ax, az, rv, { expr: "alarm" });
  }
};
/** chase: the truck bouncing across the paddock, the gunner bouncing on the tray, the emus pulling away */
const chase = (cam: CamInfo, t: number, out: Stage) => {
  const x = chaseTruckX(t), [, , lift] = bump(t, 1);
  const [gx, , gz] = tpt(x, CHASE_Z, 0, -1.25 - 0.95, 0, 0);
  out.places.push(person(cam, R(2, DIG[0], "d0"), gx, 1.14 + lift * 1.6, gz, { side: true, mirror: cam.right.x < 0 },
    {}, { mode: "sitgun", expr: t > W(98) ? "dazed" : "pained", pose: q(0.5 + 0.5 * Math.sin(t * 17), 6), blink: lidAt(T0, 2) }));
  const t0 = SHOTS[SID.chase - 1].a / FPS;
  const shots = [W(87), W(87) + 0.12, W(93), W(93) + 0.1, W(93) + 0.2, W(99), W(99) + 0.1];
  const [mx, my, mz] = tpt(x, CHASE_Z, 0, -1.25 + 0.8, 1.98 + lift, 0);
  muzzle(out, t, shots, mx, my, mz, 0.6);
  shots.forEach((s0, k) => dustAt(out, t, s0 + 0.15, x + 22 + 10 * hh(k, 41), 0, CHASE_Z - 9 + 18 * hh(k, 42), 1.2)); // all misses
  for (let k = 0; k < 24; k++) {
    const v = 12.6 + 2.6 * hh(k, 3), ex = x + 6 + 22 * hh(k, 1) + (v - 9) * (t - t0), ez = CHASE_Z - 6 + 12 * hh(k, 2) + 1.5 * Math.sin(t * 0.8 + k);
    emuGo(cam, out, 400 + k, ex, ez, 1, 0, v, { expr: hh(k, 4) < 0.5 ? "deadpan" : "smug" });
  }
};
/** aim: the gunner on the stopped truck, a six-foot emu side-on in front of the lens, staring back */
const aim = (cam: CamInfo, t: number, out: Stage) => {
  const [gx, , gz] = tpt(AIM_TRUCK[0], AIM_TRUCK[2], AIM_YAW, -2.1, 0, 0);
  out.places.push(person(cam, R(2, DIG[0], "d0"), gx, 1.14, gz, { side: false, mirror: false }, { mode: "sit", expr: t > W(111) ? "nervous" : "stern", blink: lidAt(T0, 2), look: 1 }, {}));
  stand(cam, out, MER, AIM_TRUCK[0] - 2.4, 0, AIM_TRUCK[2] + 2.0, { expr: "stern", facing: 1, look: 1 });
  emu(cam, out, 500, AIM_EMU[0], AIM_EMU[2], AIM_TRUCK[0] - AIM_EMU[0], AIM_TRUCK[2] - AIM_EMU[2], "stand", { expr: "deadpan", blink: lidAt(T0, 500, [W(113)]) });
  for (let k = 0; k < 8; k++) emuPeck(cam, out, 510 + k, AIM_EMU[0] + 4 + 14 * hh(k, 1), AIM_EMU[2] - 4 - 16 * hh(k, 2), -1, 0.2);
};
/** lookout: the tall dark lookout on the rise, the flock feeding below; on the first shot they split into small groups */
const lookout = (cam: CamInfo, t: number, out: Stage) => {
  const shot = t >= FIRST_SHOT, top = RISE_H * 0.98;
  const ts = t - FIRST_SHOT;
  if (!shot || ts < 0.2) emu(cam, out, 600, RISE[0], RISE[2], cam.pos.x - RISE[0], cam.pos.z - RISE[2], "alert", { expr: shot ? "alarm" : "stare", dark: true }, top, false, 1.08);
  else emuGo(cam, out, 600, RISE[0] + 12 * (ts - 0.2), RISE[2] - 2 * (ts - 0.2), 1, -0.15, 12, { expr: "alarm", dark: true }, Math.max(0, top - 4 * (ts - 0.2)));
  const groups = 7;
  for (let k = 0; k < 72; k++) {
    const g = k % groups, ga = (g / groups) * 6.283 + 0.4, r0 = 8 + 14 * hh(k, 1), a0 = -2.6 + 4.0 * hh(k, 2); // none in front of the low lens
    const x0 = RISE[0] + Math.cos(a0) * r0, z0 = RISE[2] + Math.sin(a0) * r0;
    const tk = ts - 0.15 - 0.3 * hh(k, 3);
    if (!shot || tk < 0) { emuPeck(cam, out, 610 + k, x0, z0, hh(k, 4) - 0.5, 0.5); continue; }
    // each group gathers toward its own heading and streams out along it
    const v = 11 + 2 * hh(k, 5), d = v * tk, gx = Math.cos(ga), gz = Math.sin(ga);
    const pull = Math.min(1, d / 14), cx = RISE[0] + gx * (r0 + d), cz = RISE[2] + gz * (r0 + d);
    const x = x0 + (cx - x0) * pull + gx * 0, z = z0 + (cz - z0) * pull;
    emuGo(cam, out, 610 + k, x + (hh(k, 6) - 0.5) * 3, z + (hh(k, 7) - 0.5) * 3, gx, gz, v, { expr: "alarm" });
  }
  // the distant gun that fires the first shot
  const G: V3 = [RISE[0] - 26, 0, RISE[2] - 10];
  out.places.push(person(cam, R(3, DIG[1], "d1"), G[0], 0, G[2], { side: true, mirror: cam.right.x < 0 }, {}, { mode: "sitgun", expr: "stern", blink: 0 }));
  muzzle(out, t, [FIRST_SHOT, FIRST_SHOT + 0.11], G[0] + 1.2, 0.95, G[2] + 0.4, 2.2);
};
/** count (golden, a month later): the major at his table with the ledger; an emu strolls past on "per bird" */
const count = (cam: CamInfo, t: number, out: Stage) => {
  const writing = t < W(148);
  stand(cam, out, MER, TABLE[0] - 0.1, 0, TABLE[2] - 0.75, { expr: t > W(150) - 0.1 ? "stern" : writing ? "neutral" : "nervous",
    prop: writing ? ["pen", q(0.5 + 0.5 * Math.sin(t * 11), 8)] : undefined, look: writing ? 0 : 0 }, [W(145) - 0.1, W(150) - 0.1]);
  const n = q(clamp01((t - SHOTS[SID.count - 1].a / FPS) / 6), 20);
  out.fx.push({ key: `ledger${n}`, cw: 600, ch: 420, draw: (p) => fxLedger(p, n), x: TABLE[0] + 0.15, y: 0.81, z: TABLE[2] + 0.05, w: 0.6, h: 0.42, flat: true });
  const ts = t - (W(152) - 1.0); // crosses behind the major, on the line of sight, on "per bird"
  if (ts > 0) emuGo(cam, out, 700, TABLE[0] - 3.5 + 1.4 * ts, TABLE[2] - 6.6, 1, 0, 1.4, { expr: "smug" });
};
/** again: the paddock full of emus again; three small soldiers on the road */
const again = (cam: CamInfo, t: number, out: Stage) => {
  for (let k = 0; k < 150; k++) {
    const x = -50 + 100 * hh(k, 1), z = -9 - 80 * hh(k, 2) ** 0.8;
    if (hh(k, 3) < 0.6) emuPeck(cam, out, 800 + k, x, z, hh(k, 4) - 0.5, hh(k, 5) - 0.5);
    else emuGo(cam, out, 800 + k, x + 0.8 * (t % 30) * (hh(k, 4) - 0.5), z, hh(k, 4) - 0.5, 0.3, 0.8);
  }
  [-8, -6.6, -5.2].forEach((x, k) => stand(cam, out, R(2 + k, k === 1 ? MEREDITH : DIG[k], k === 1 ? "meredith" : `d${k}`), x, 0, 1.0, { expr: "dazed" }));
};
/** tank: one emu walking straight at the lens while bullets kick up dust all around it */
const tank = (cam: CamInfo, t: number, out: Stage) => {
  const z = tankEmuZ(t);
  emuGo(cam, out, 900, 0, z, 0, 1, 1.1, { expr: "smug" });
  const t0 = SHOTS[SID.tank - 1].a / FPS;
  for (let k = 0; k < 14; k++) {
    const s0 = t0 + 0.2 + k * 0.28 + 0.1 * hh(k, 1), a = hh(k, 2) * 6.283, r = 1.0 + 1.8 * hh(k, 3);
    dustAt(out, t, s0, Math.cos(a) * r, 0, tankEmuZ(s0) + Math.sin(a) * r * 0.6 - 0.6, 1.1 + 0.5 * hh(k, 4));
  }
  for (let k = 0; k < 10; k++) emuPeck(cam, out, 910 + k, -14 + 28 * hh(k, 1), -14 - 20 * hh(k, 2), hh(k, 3) - 0.5, 0.4);
};
/** home (golden): the truck leaves west with the soldiers on the back; an emu steps in on "stayed" and turns to us */
const home = (cam: CamInfo, t: number, out: Stage) => {
  const x = homeTruckX(t), [, , lift] = bump(t, 0.25), yaw = Math.PI;
  [[-2.4, 0.45, MEREDITH], [-2.4, -0.45, DIG[1]], [-1.9, 0, DIG[0]]].forEach(([lx, lz, o], k) => {
    const [px, , pz] = tpt(x, -1.2, yaw, lx as number, 0, lz as number);
    out.places.push(person(cam, R(1 + k, o as Outfit, k ? `d${k}` : "meredith"), px, 1.14 + lift, pz, { side: false, mirror: false },
      { mode: "sit", expr: "dazed", blink: lidAt(T0, 1 + k) }, {}));
  });
  const tIn = W(185) - 0.5, tStop = W(186) + 0.2;
  if (t > tIn) {
    if (t < tStop) emuGo(cam, out, 950, 12.6 - 3.2 * (t - tIn) / (tStop - tIn), 1.3, -1, 0, 3.2 / (tStop - tIn), { expr: "smug" });
    else emu(cam, out, 950, 9.4, 1.3, cam.pos.x - 9.4, cam.pos.z - 1.3, "stand", { expr: t > tStop + 0.35 ? "smug" : "deadpan", blink: lidAt(T0, 950, [tStop + 0.35]) });
  }
  for (let k = 0; k < 12; k++) emuPeck(cam, out, 960 + k, -20 + 34 * hh(k, 1), -9 - 16 * hh(k, 2), hh(k, 3) - 0.5, 0.6);
};

/** everything with a face in shot `id` at time t */
export const stage = (id: number, t: number, cam: CamInfo): Stage => {
  const out: Stage = { places: [], fx: [] };
  const s = SHOTS[id - 1];
  LNAME = s.light; T0 = t;
  findSun(cam, SUN);
  switch (s.set) {
    case "hook": hook(cam, t, out); break;
    case "invade": invade(cam, t, out); break;
    case "fence": fence(cam, t, out); break;
    case "farmers": farmers(cam, t, out); break;
    case "arrive": arrive(cam, t, out); break;
    case "bullets": arrive(cam, t, out, true); break;
    case "ambush": ambush(cam, t, out); break;
    case "chase": chase(cam, t, out); break;
    case "aim": aim(cam, t, out); break;
    case "lookout": lookout(cam, t, out); break;
    case "count": count(cam, t, out); break;
    case "again": again(cam, t, out); break;
    case "tank": tank(cam, t, out); break;
    case "home": home(cam, t, out); break;
  }
  return out;
};
export { FPS, burst, fxBurst, fxFeather, fxPuff, FENCE_Z };
