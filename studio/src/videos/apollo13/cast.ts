// Our cast as lit flat sprites in the 3D world. Each frame every character asks for a drawing (a key + a draw call);
// the pool keeps one canvas per distinct drawing, so soldiers marching in step share canvases (7 head shapes x 4
// outfits). Characters are yaw-only billboards shaded by cardShade() (scene tint, bright floor, side gradient toward
// the sun, painted crescent in the drawing); standing ones get a soft multiply contact blob. Effects are unlit cards.
// Cards, effects and blobs live on the NOINK layer so the world ink pass never outlines their quads.
import * as THREE from "three";
import {
  Pen, bodyFront, bodySide, fxBurst, fxShadow, fxContact, fxSplash, Outfit, Expr, FrontOpts, SideOpts, fxBreath,
  astronaut, controller, engineer, fxSock, fxCanSquare, fxCanPile, fxBag, fxCardboard, fxHose, fxTape, fxMailbox, fxBox, fxCO2,
} from "./toon";
import {
  FPS, SHOTS, SID, V3, W, TB, BAY, SOCKET, MAILBOX, BONK, TSPLASH, O0, M0, T0, ROWS, cab, smooth, clamp01,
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
const ASTRO = [0, 1, 2].map((v) => astronaut(v));
const CTRL = [0, 1, 2, 3, 4, 5].map((v) => controller(v));
const ENG = [0, 1, 2].map((v) => engineer(v));
/** head-shape seed: 7 shapes, so marching soldiers in step still share canvases */
const seedOf = (i: number) => ((i * 5 + 3) % 7) + 1;
/** drawing resolution by distance: [canvas w, h, scale from the 600 x 1000 design]; sized for the 1440 x 2560 final */
const tier = (d: number): [number, number, number] =>
  d < 3.2 ? [1800, 3000, 3.0] : d < 6.5 ? [1080, 1800, 1.8] : d < 16 ? [480, 800, 0.8] : [240, 400, 0.4];

// ---------------- light ----------------
const SUN = new THREE.Vector3(0.5, 0.75, -0.4).normalize();
const tmp = new THREE.Vector3();
let LNAME: "day" | "golden" | "space" | "cold" = "day";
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
const CONTACT: Record<"day" | "golden" | "space" | "cold", [number, number, number]> = { day: [0.2, 0.21, 0.33], golden: [0.24, 0.2, 0.33], space: [0.2, 0.21, 0.33], cold: [0.26, 0.28, 0.4] };
const TAIL: [number, number, number] = [0.42, 0.44, 0.62];
const toSrgb = (v: number) => { const c = clamp01(v); return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055; };
const hexOf = (c: [number, number, number], k: number) => "#" + c.map((v) => Math.round(255 * toSrgb(1 - (1 - v) * k)).toString(16).padStart(2, "0")).join("");
const blob = (out: Stage, x: number, y: number, z: number, sc = 1, k = 1) => {
  const hl = Math.hypot(SUN.x, SUN.z) || 1, ox = -SUN.x / hl, oz = -SUN.z / hl, rot = Math.atan2(-ox, -oz);
  if (LNAME === "day" || LNAME === "space") {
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
  const blink = fo.expr === "whistle" ? 0 : lidAt(TNOW, who.i, swaps);
  out.places.push(person(cam, who, x, y, z, { side: false, mirror: !!fo.facing && fo.facing < 0 }, { mode: "stand", blink, ...fo }, {}, scale));
  if (shadow) blob(out, x, y, z, scale);
};
let TNOW = 0; // time of the frame being staged (for blinks)

/** someone walking / running along (dx, dz) at speed v (m/s): side or front view by the lens, planted 0.8 m steps */
const walker = (cam: CamInfo, out: Stage, who: Role, x: number, z: number, dx: number, dz: number, v: number, expr: Expr, extra: FrontOpts = {}, y = 0) => {
  const view = viewOf(cam, x, z, dx, dz), ph = q(((TNOW * v) / 1.6 + hh(who.i, 5)) % 1, 120);
  const blink = lidAt(TNOW, who.i);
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

// ---------------- Apollo 13 scenes ----------------
const LOVELL = R(1, ASTRO[0], "a0"), HAISE = R(2, ASTRO[1], "a1"), SWIGERT = R(3, ASTRO[2], "a2");
const P = (v: V3, dx = 0, dy = 0, dz = 0): V3 => [v[0] + dx, v[1] + dy, v[2] + dz];
/** a camera-facing prop card standing with its bottom at y (or centred when centre = true) */
const card = (out: Stage, key: string, cw: number, ch: number, draw: (p: Pen) => void, at: V3, w: number, rot = 0, soft = false) =>
  out.fx.push({ key, cw, ch, draw, x: at[0], y: at[1], z: at[2], w, h: (w * ch) / cw, rot, soft });
/** frosty breath puffs from a mouth every ~1.6 s */
const breath = (cam: CamInfo, out: Stage, t: number, mouth: V3, k: number, big = 1) => {
  const u = ((t + k * 0.53) % 1.6) / 1.6;
  if (u > 0.65) return;
  const uu = q(u / 0.65, 20);
  out.fx.push({ key: `breath${uu}`, cw: 300, ch: 300, draw: (p) => fxBreath(p, uu), x: mouth[0] + cam.right.x * (0.2 + 0.3 * uu), y: mouth[1] - 0.06 + 0.08 * uu,
    z: mouth[2] + cam.right.z * (0.12 + 0.22 * uu) + 0.04, w: 0.3 * big, h: 0.3 * big, soft: true });
};
const MOUTH = 1.58; // mouth height of a standing astronaut card (m)
/** the oxygen venting out of the open bay: a soft white plume pushed out along +z, debris flecks; strength fades */
const vent = (out: Stage, t: number, strength: number) => {
  const sB = t - TB;
  if (sB < 0 || strength <= 0) return;
  for (let k = 0; k < 9; k++) {
    const u = ((t * 0.55 + hh(k, 31)) % 1), r = 1.2 + 5.5 * u, d = 0.8 + 6.5 * u ** 0.8;
    const sz = (1.4 + 5.5 * u) * strength * Math.min(1, sB * 3);
    if (sz < 0.1) continue;
    const a = q(1 - u, 10);
    out.fx.push({ key: `vap${a}`, cw: 300, ch: 300, draw: (p) => { p.g.globalAlpha = 0.25 + 0.65 * a; p.ell(150, 150, 120, 95, "#f4f8ff", 0); p.ell(105, 170, 70, 55, "#ffffff", 0); p.g.globalAlpha = 1; },
      x: BAY[0] + (hh(k, 32) - 0.5) * r, y: BAY[1] + (hh(k, 33) - 0.5) * r * 0.7, z: BAY[2] + d, w: sz, h: sz * 0.8, soft: true, rot: hh(k, 34) * 6 });
  }
  if (sB < 2.5) for (let k = 0; k < 12; k++) { // flecks of insulation
    const sp = 3 + 6 * hh(k, 41), x = BAY[0] + (hh(k, 42) - 0.5) * 2 * sp * sB, y = BAY[1] + (hh(k, 43) - 0.5) * 1.6 * sp * sB, z = BAY[2] + 0.3 + sp * sB;
    out.fx.push({ key: "fleck", cw: 64, ch: 64, draw: (p) => p.poly([[10, 20], [50, 8], [56, 44], [20, 56]], "#3a3540", 4), x, y, z, w: 0.22, h: 0.22, rot: sB * 9 + k });
  }
};
const sockAt = (t: number): V3 => cab(-0.2 + 0.03 * Math.sin(t * 1.3), 1.78 + 0.04 * Math.sin(t * 1.9), -0.3);
/** sock: Lovell eyeing a sock floating past his head */
const sockScene = (cam: CamInfo, t: number, out: Stage) => {
  stand(cam, out, LOVELL, ...cab(-0.62, 0, -0.55), { expr: "nervous", look: 1, facing: 1 });
  stand(cam, out, HAISE, ...cab(0.55, 0, -0.85), { expr: "neutral", look: -1 });
  card(out, "sock", 400, 400, fxSock, sockAt(t), 0.42, 0.25 * Math.sin(t * 0.9) - 0.3);
};
/** problem: the master alarm; Lovell calm on the radio, Haise startled */
const problem = (cam: CamInfo, t: number, out: Stage) => {
  stand(cam, out, LOVELL, ...cab(-0.62, 0, -0.6), { expr: "stern", look: 0 });
  stand(cam, out, HAISE, ...cab(0.62, 0, -0.7), { expr: "shock", look: -1, up: 0.6 });
  stand(cam, out, SWIGERT, ...cab(0.05, 0, -0.15), { expr: "nervous", look: 1 });
};
/** cold: the three huddled in the dark lander, shivering, breath clouds */
const cold = (cam: CamInfo, t: number, out: Stage) => {
  const sh = (k: number) => 0.012 * Math.sin(t * 55 + k);
  const late = t >= W(64) - 0.1; // "them": the camera finds Lovell; on "So what will?" they look at each other
  stand(cam, out, LOVELL, ...cab(-0.75 + sh(1), 0, -0.5), { expr: late ? "nervous" : "pained", look: late ? 1 : 0 });
  stand(cam, out, HAISE, ...cab(0.75 + sh(2), 0, -0.55), { expr: "pained", look: -1 });
  stand(cam, out, SWIGERT, ...cab(0.12 + sh(3), 0, -0.1), { expr: late ? "nervous" : "pained", look: 0 });
  breath(cam, out, t, cab(-0.75, MOUTH, -0.45), 1); breath(cam, out, t, cab(0.75, MOUTH, -0.5), 2); breath(cam, out, t, cab(0.12, MOUTH, -0.05), 3);
};
/** breath: Haise's breath; from "dioxide" CO2 clouds pile up under the ceiling */
const breathScene = (cam: CamInfo, t: number, out: Stage) => {
  stand(cam, out, HAISE, ...cab(0.75, 0, -0.55), { expr: t > W(70) - 0.1 ? "nervous" : "neutral", look: t > W(75) ? -1 : 0 }, [W(70)]);
  stand(cam, out, LOVELL, ...cab(-0.7, 0, -0.5), { expr: "pained", look: 1 });
  breath(cam, out, t, cab(0.75, MOUTH, -0.5), 0, 1.3);
  const n0 = W(71) - 0.2;
  for (let k = 0; k < 7; k++) {
    const born = n0 + k * 0.32;
    if (t < born) continue;
    const u = clamp01((t - born) / 2.2), uu = q(u, 12);
    const x = 0.75 + (hh(k, 51) - 0.6) * 1.6, z = -0.5 + (hh(k, 52) - 0.5) * 0.6;
    card(out, `co2${uu}`, 400, 300, (p) => fxCO2(p, uu), cab(x, 1.62 + 0.55 * smooth(u) + 0.12 * hh(k, 53), z), 0.42 + 0.12 * u, 0, true);
  }
};
const CAN_W = 0.4;
/** spare: Swigert brings a square canister from the command module; then the pile ("plenty") */
const spare = (cam: CamInfo, t: number, out: Stage) => {
  const pile = t >= W(87) - 0.1;
  stand(cam, out, SWIGERT, ...cab(0.25, 0, -0.45), { expr: pile ? "grin" : "smile" }, [W(87)]);
  stand(cam, out, HAISE, ...cab(0.95, 0, -0.75), { expr: pile ? "smile" : "neutral", look: -1 });
  stand(cam, out, LOVELL, ...cab(-0.85, 0, -0.65), { expr: "neutral", look: 1 });
  card(out, "canSq", 500, 500, fxCanSquare, cab(0.28, 1.0 + 0.015 * Math.sin(t * 3), -0.2), CAN_W);
  if (pile) { const k = easeIn(clamp01((t - (W(87) - 0.1)) / 0.25)); card(out, "canPile", 700, 500, fxCanPile, cab(-0.05, 0.42 + 0.33 * k, 0.55), 0.95 * k); }
};
const easeIn = (u: number) => 1 - (1 - u) ** 3;
/** square: the canister close up ("they're square"), then pushed at the round socket: bonk */
const squareScene = (cam: CamInfo, t: number, out: Stage) => {
  if (t < W(94) - 0.1) {
    stand(cam, out, HAISE, ...cab(0.82, 0, -0.85), { expr: t > W(92) ? "neutral" : "smile", look: 1 }, [W(92)]);
    const wig = t > W(92) && t < W(93) + 0.3 ? 0.08 * Math.sin((t - W(92)) * 20) : 0;
    card(out, "canSq", 500, 500, fxCanSquare, cab(1.05, 1.3, -0.25), CAN_W, wig);
    return;
  }
  // pushed toward the socket from the lens side, bonks on "round" and bounces back
  const a0 = W(94) - 0.1, home = cab(1.25, 1.27, 0.0), hit = P(SOCKET, -0.24, 0.02, 0.05);
  let k = clamp01((t - a0) / (BONK - a0)); k = k * k;
  let pos: V3 = [home[0] + (hit[0] - home[0]) * k, home[1] + (hit[1] - home[1]) * k, home[2] + (hit[2] - home[2]) * k];
  if (t > BONK) { const b = t - BONK, back = 0.12 * Math.exp(-b * 3) * Math.abs(Math.sin(b * 9)) + 0.05 * (1 - Math.exp(-b * 3)); pos = P(hit, -back, 0, back * 0.5); }
  card(out, "canSq", 500, 500, fxCanSquare, pos, CAN_W, t > BONK ? 0.1 * Math.exp(-(t - BONK) * 4) * Math.sin((t - BONK) * 30) : 0);
  burst(out, t, BONK, hit[0] + 0.05, hit[1] + 0.12, hit[2] - 0.05, 0.38, 5 / FPS);
};
/** houston: rows of flight controllers at their consoles */
const houston = (cam: CamInfo, t: number, out: Stage) => {
  const close = t >= W(110) - 0.1;
  ROWS.forEach((r, ri) => {
    for (let k = 0; k < 7; k++) {
      const i = ri * 7 + k, x = M0[0] - 3.9 + k * 1.3 + (ri % 2) * 0.65, z = M0[2] + r.z + 0.85;
      const who = R(20 + i, CTRL[i % 6], `c${i % 6}`);
      const view = viewOf(cam, x, z, 0, -1);
      const expr: Expr = ["stern", "nervous", "neutral", "stern"][(i + ri) % 4] as Expr;
      const blink = lidAt(t, 20 + i);
      out.places.push(person(cam, who, x, r.y, z, close ? { side: false, mirror: false } : view, { mode: "stand", expr, blink, look: -1 }, { mode: "stand", expr, blink }));
    }
  });
};
/** table: the engineers tip out what the crew has on board; the items land one by one on their words */
const ITEMS: { w: number; key: string; cw: number; ch: number; draw: (p: Pen) => void; x: number; z: number; wd: number }[] = [
  { w: 121, key: "bag", cw: 400, ch: 400, draw: fxBag, x: -0.58, z: 0.05, wd: 0.38 },
  { w: 123, key: "cardboard", cw: 400, ch: 500, draw: fxCardboard, x: -0.22, z: 0.0, wd: 0.32 },
  { w: 124, key: "hose", cw: 500, ch: 400, draw: fxHose, x: 0.14, z: 0.08, wd: 0.4 },
  { w: 127, key: "tape", cw: 400, ch: 400, draw: fxTape, x: 0.46, z: 0.02, wd: 0.26 },
  { w: 131, key: "sockT", cw: 400, ch: 400, draw: fxSock, x: 0.2, z: 0.36, wd: 0.3 },
];
const table = (cam: CamInfo, t: number, out: Stage) => {
  const sock = t >= W(131) - 0.1;
  stand(cam, out, R(40, ENG[0], "e0"), ...P(T0, -0.85, 0, -0.95), { expr: sock ? "grin" : "stern", look: 1 }, [W(131)]);
  stand(cam, out, R(41, ENG[1], "e1"), ...P(T0, 0.05, 0, -1.05), { expr: sock ? "smile_closed" : "stern", point: t > W(113) && t < W(121) ? q(smooth((t - W(113)) / 0.3), 10) : undefined }, [W(131)]);
  stand(cam, out, R(42, ENG[2], "e2"), ...P(T0, 0.9, 0, -0.9), { expr: sock ? "laugh" : "nervous", look: -1 }, [W(131)]);
  card(out, "box", 500, 400, fxBox, P(T0, -1.05, 0.8 + 0.2, 0.0), 0.5);
  for (const it of ITEMS) {
    const t0 = W(it.w) - 0.12;
    if (t < t0) continue;
    const u = clamp01((t - t0) / 0.16), bounce = t > t0 + 0.16 ? 0.03 * Math.exp(-(t - t0 - 0.16) * 8) * Math.abs(Math.sin((t - t0) * 20)) : 0;
    const h = (it.wd * it.ch) / it.cw;
    card(out, it.key, it.cw, it.ch, it.draw, P(T0, it.x, 0.8 + h / 2 + 0.35 * (1 - u) ** 2 + bounce, it.z), it.wd);
  }
};
/** build: the finished "mailbox" taped to the socket; the lamp dies, the crew relaxes */
const buildScene = (cam: CamInfo, t: number, out: Stage) => {
  const ok = t >= W(138) - 0.1;
  stand(cam, out, HAISE, ...cab(0.85, 0, -1.0), { expr: ok ? "relief" : "nervous", look: 1 }, [W(138)]);
  stand(cam, out, SWIGERT, ...cab(-0.25, 0, -0.75), { expr: ok ? "relief_open" : "neutral", look: 1 }, [W(138)]);
  card(out, "mailbox", 700, 600, (p) => fxMailbox(p, true), P(MAILBOX, 0, 0, 0), 0.62);
};
/** end: the mailbox close, the sock sticking out; Lovell's satisfied nod */
const endScene = (cam: CamInfo, t: number, out: Stage) => {
  stand(cam, out, LOVELL, ...cab(0.85, 0, -1.05), { expr: "smile_closed", look: 1 });
  card(out, "mailbox", 700, 600, (p) => fxMailbox(p, true), P(MAILBOX, 0, 0, 0), 0.62);
};
/** splash: spray when the capsule hits the water */
const splash = (cam: CamInfo, t: number, out: Stage) => {
  const u = (t - TSPLASH) / 0.9;
  if (u >= 0 && u < 1) { const uu = q(u, 30); card(out, `splash${uu}`, 800, 800, (p) => fxSplash(p, uu), P(O0, 0, 4.5, 0), 12); }
};

/** everything with a face in shot `id` at time t */
export const stage = (id: number, t: number, cam: CamInfo): Stage => {
  const out: Stage = { places: [], fx: [] };
  const s = SHOTS[id - 1];
  LNAME = s.light; TNOW = t;
  findSun(cam, SUN);
  switch (s.set) {
    case "sock": sockScene(cam, t, out); break;
    case "bang": vent(out, t, 1); burst(out, t, TB, BAY[0], BAY[1], BAY[2] + 0.6, 7, 7 / FPS); break;
    case "hide": vent(out, t, Math.max(0.25, 1 - (t - W(31)) / 9)); break;
    case "problem": problem(cam, t, out); break;
    case "cold": cold(cam, t, out); break;
    case "breath": breathScene(cam, t, out); break;
    case "spare": spare(cam, t, out); break;
    case "square": squareScene(cam, t, out); break;
    case "houston": houston(cam, t, out); break;
    case "table": table(cam, t, out); break;
    case "build": buildScene(cam, t, out); break;
    case "end": endScene(cam, t, out); break;
    case "splash": splash(cam, t, out); break;
    default: break;
  }
  return out;
};
export { FPS };
