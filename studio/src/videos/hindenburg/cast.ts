// Our cast as lit flat sprites in the 3D world. Each frame every character asks for a drawing (a key + a draw call);
// the pool keeps one canvas per distinct drawing, so soldiers marching in step share canvases (7 head shapes x 4
// outfits). Characters are yaw-only billboards shaded by cardShade() (scene tint, bright floor, side gradient toward
// the sun, painted crescent in the drawing); standing ones get a soft multiply contact blob. Effects are unlit cards.
// Cards, effects and blobs live on the NOINK layer so the world ink pass never outlines their quads.
import * as THREE from "three";
import {
  Pen, bodyFront, bodySide, fxBurst, fxShadow, fxContact, Outfit, Expr, FrontOpts, SideOpts,
  folk1919, sailor, OFFICER_N, STEWARD, PASSENGER, CAMERAMAN, KID37, fxFlame, fxSmoke, fxBalloon, fxLiner, fxLighter, fxNewsCam, fxCig, fxBreath,
} from "./toon";
import {
  FPS, SHOTS, SID, V3, W, WE, sAt, smooth, clamp01, shipAt, hullPoint, ShipPose, KID_AT, DEPOT, ROOM, CAMS_PLAT, T_FLAME, SHIP_L,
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
  /** HDR multiplier for flames (bloom threshold is 1.0) */
  glow(k: number) { this.mat.color.setScalar(k); this.soft.color.setScalar(k); }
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
export type FxPlace = { key: string; cw: number; ch: number; draw: (p: Pen) => void; x: number; y: number; z: number; w: number; h: number; flat?: boolean; tiltX?: number; rot?: number; soft?: boolean; glow?: number; order?: number };
/** sun = world direction TOWARD the sun (optional: when absent the scene's shadow-casting light is used) */
export type CamInfo = { pos: THREE.Vector3; right: THREE.Vector3; sun?: THREE.Vector3 };

const hh = (i: number, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
const q = (v: number, n = 120) => Math.round(v * n) / n;
const FOLK = [0, 1, 2, 3, 4, 5].map((v) => folk1919(v));
const CREW = [0, 1, 2, 3, 4, 5].map((v) => sailor(v));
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

// ---------------- the fire ----------------
/** flames along the burn front and over the burned part, a fireball over the tail early on, smoke above */
const fire = (t: number, out: Stage, P: ShipPose, s: number, scale = 1) => {
  if (s < 0) return;
  const k = Math.floor(t * 12);
  // first flame: a small tongue on top just ahead of the upper fin
  if (s < 1.2) {
    const g = smooth(s / 0.5), p = hullPoint(P, 0.13, Math.PI / 2, 1.02);
    out.fx.push({ key: `flame${k % 6}|0`, cw: 400, ch: 600, draw: (pp) => fxFlame(pp, k % 6, 0), x: p[0], y: p[1] + 3 * g, z: p[2], w: 6 * g, h: 9 * g, glow: 1.6 });
  }
  if (s < 0.25) return;
  const B = P.burn;
  // fireball over the tail section (s 0.3 .. 7)
  if (s < 8) {
    const g = smooth((s - 0.25) / 1.2) * (1 - smooth((s - 5) / 3));
    for (let i = 0; i < 9; i++) {
      const u = 0.06 + 0.04 * i, p = hullPoint(P, Math.min(u, B), Math.PI / 2 + (hh(i, 1) - 0.5) * 1.6, 1.0);
      const sz = (34 + 26 * hh(i, 2)) * g * (0.6 + 0.4 * smooth((s - 0.3) / 2));
      if (sz < 2) continue;
      const kk = (k + i) % 6;
      out.fx.push({ key: `flame${kk}|${i % 3}`, cw: 400, ch: 600, draw: (pp) => fxFlame(pp, kk, i % 3), x: p[0], y: p[1] + sz * 0.35, z: p[2], w: sz * 0.75, h: sz * 1.1, glow: 1.8, order: 2 });
    }
  }
  // tongues around the front ring (top half and sides) and dying flames over the burned frame
  const front = Math.min(1, B);
  if (front < 0.999 || s < 40) {
    for (let i = 0; i < 12; i++) {
      const a = -0.4 + (Math.PI + 0.8) * (i / 11), p = hullPoint(P, Math.max(0.02, front - 0.01), a, 1.0);
      const sz = (12 + 9 * hh(i, 4)) * (front < 0.999 ? 1 : Math.max(0, 1 - (s - 34) / 6)) * scale;
      if (sz < 1.5) continue;
      const kk = (k + i * 2) % 6;
      out.fx.push({ key: `flame${kk}|${i % 3}`, cw: 400, ch: 600, draw: (pp) => fxFlame(pp, kk, i % 3), x: p[0], y: p[1] + sz * 0.4, z: p[2], w: sz * 0.7, h: sz, glow: 1.7, order: 2 });
    }
    for (let i = 0; i < 22; i++) {
      const u = front * hh(i, 6), a = -0.3 + (Math.PI + 0.6) * hh(i, 7), p = hullPoint(P, u, a, 0.9);
      const age = (front - u) * SHIP_L / 30, sz = (16 * Math.max(0.5, 1 - age * 0.25) + 3) * scale * (s > 40 ? Math.max(0, 1 - (s - 40) / 30) : 1);
      if (sz < 2) continue;
      const kk = (k + i) % 6;
      out.fx.push({ key: `flame${kk}|${i % 3}`, cw: 400, ch: 600, draw: (pp) => fxFlame(pp, kk, i % 3), x: p[0], y: p[1] + sz * 0.4, z: p[2], w: sz * 0.7, h: sz, glow: 1.5, order: 1 });
    }
  }
  // smoke: dark puffs rising and drifting away from the burned part
  const n = s > 60 ? 10 : 14;
  for (let i = 0; i < n; i++) {
    const u0 = Math.min(front, 1) * hh(i, 8), base = hullPoint(P, u0, Math.PI / 2, 0.8);
    const life = ((t * 0.18 + hh(i, 9)) % 1), rise = 18 + 70 * life;
    const sz = (22 + 30 * life) * (s > 60 ? 0.7 : 1);
    out.fx.push({ key: `smoke${i % 4}`, cw: 400, ch: 400, draw: (pp) => fxSmoke(pp, i % 4, 0.55), x: base[0] + 25 * life, y: base[1] + rise, z: base[2] - 10 * life, w: sz, h: sz, soft: true, order: -1 });
  }
};

// ---------------- the scenes ----------------
/** spectators along the fence, z = 72..80, facing the field (front view: they look toward the lens side) */
const crowd = (cam: CamInfo, t: number, out: Stage, x0: number, x1: number, expr: Expr, n = 18, react = 0) => {
  for (let k = 0; k < n; k++) {
    const x = x0 + (x1 - x0) * (k + hh(k, 31) * 0.6) / n, z = 71.2 + 3.5 * hh(k, 32) + (k % 3) * 1.6;
    const who = R(200 + k, FOLK[k % 6], `f${k % 6}`);
    const fo: FrontOpts = { expr: react && k % 3 === 0 ? "shock" : expr, look: (k % 2 ? 1 : -1) * 0.5 };
    if (react) { if (k % 4 === 0) fo.up = 0.8; else if (k % 4 === 2) fo.wave = q(0.6 + 0.3 * Math.sin(t * 6 + k), 10); }
    stand(cam, out, who, x, 0, z, fo);
  }
};
/** ground crew sailors in rows on the field */
const groundCrew = (cam: CamInfo, t: number, out: Stage, pts: [number, number][], expr: Expr, up = 0) =>
  pts.forEach(([x, z], k) => stand(cam, out, R(300 + k, CREW[k % 6], `c${k % 6}`), x, 0, z, { expr, up: up ? q(up, 10) : undefined, look: k % 2 ? 1 : -1 }));
const crewRows = (cx: number, cz: number, n: number, dz = 1.6): [number, number][] =>
  Array.from({ length: n }, (_, k) => [cx + (k % 4) * 1.4 + hh(k, 40) * 0.5, cz + Math.floor(k / 4) * dz + hh(k, 41) * 0.5] as [number, number]);

const hook = (cam: CamInfo, t: number, out: Stage, id: number) => {
  const P = shipAt(id, t), s = sAt(id, t);
  fire(t, out, P, s);
  // spectators in the foreground, frozen in shock
  const sp: [number, number][] = [[96, 97], [99.5, 99], [93, 100], [102, 96]];
  sp.forEach(([x, z], k) => stand(cam, out, R(10 + k, FOLK[(k * 2 + 1) % 6], `f${(k * 2 + 1) % 6}`), x, 0, z, { expr: "shock", up: k % 2 ? 0.8 : undefined, look: -1 }));
  groundCrew(cam, t, out, [[40, 30], [52, 42], [30, 46], [64, 26]].map(([x, z], k) => [x + 2.5 * t * (k % 2 ? 1 : 0.6), z + 2 * t] as [number, number]), "shock", 0.9);
};
const hook2 = (cam: CamInfo, t: number, out: Stage, id: number) => {
  const P = shipAt(id, t), s = sAt(id, t);
  fire(t, out, P, s, 0.6);
  // survivors and sailors coming out of the smoke toward the lens
  const t0 = W(13) - 0.15;
  for (let k = 0; k < 6; k++) {
    const x = -72 + 5 * hh(k, 50) + (k % 3) * 3.2, z = 30 + 3.4 * (t - t0) * (0.9 + 0.3 * hh(k, 51)) + (k % 2) * 4;
    const who = k % 3 === 0 ? R(20 + k, CREW[k % 6], `c${k % 6}`) : R(20 + k, k === 4 ? PASSENGER : FOLK[(k + 2) % 6], k === 4 ? "pass" : `f${(k + 2) % 6}`);
    walker(cam, out, who, x, z, 0.15, 1, 3.2, k % 2 ? "dazed" : "relief_open");
  }
};
const est = (cam: CamInfo, t: number, out: Stage, id: number) => {
  crowd(cam, t, out, 20, 100, "smile", 24);
  void id; void fxLiner;
};
const balloon = (cam: CamInfo, t: number, out: Stage) => {
  crowd(cam, t, out, -6, 30, "smile", 14);
  const [kx, , kz] = KID_AT;
  const look = t > W(45) ? 0.6 : 0;
  out.places.push(person(cam, R(40, KID37, "kid"), kx, 0, kz, { side: false, mirror: false },
    { mode: "stand", expr: t > W(55) ? "grin" : "smile", look, blink: lidAt(t, 40), up: 0.55 }, {}, 0.72));
  blob(out, kx, 0, kz, 0.72);
  stand(cam, out, R(41, FOLK[1], "f1"), kx - 0.9, 0, kz + 0.4, { expr: "smile", look: 1 });
  // the balloon: on "air pushes it up" it tugs upward
  const tug = t > W(57) - 0.1 ? 0.12 * smooth((t - W(57) + 0.1) / 0.4) : 0, sway = Math.sin(t * 1.7) * 0.6;
  out.fx.push({ key: `balloon${q(sway, 6)}`, cw: 200, ch: 600, draw: (p) => fxBalloon(p, "#e2453c", sway), x: kx + 0.22, y: 1.05 + 0.86 + tug, z: kz + 0.05, w: 0.6, h: 1.8 });
};
const helium = (cam: CamInfo, t: number, out: Stage) => {
  groundCrew(cam, t, out, crewRows(-20, 0, 16), "neutral");
  groundCrew(cam, t, out, crewRows(-30, 30, 12), "neutral");
};
const depot = (cam: CamInfo, t: number, out: Stage) => {
  const shake = t > W(77) - 0.1 ? q(Math.sin((t - W(77)) * 14) * 10 * (1 - smooth((t - W(79)) / 0.6)), 4) : 0;
  stand(cam, out, R(50, OFFICER_N, "officer"), DEPOT[0] + 0.6, 0, DEPOT[2] + 1.6, { expr: t > W(77) - 0.1 ? "stern" : "neutral", headTilt: shake, facing: -1 }, [W(77)]);
  stand(cam, out, R(51, CREW[2], "c2"), DEPOT[0] - 2.6, 0, DEPOT[2] + 0.2, { expr: "neutral", look: 1 });
};
const hydrogen = (cam: CamInfo, t: number, out: Stage) => {
  groundCrew(cam, t, out, crewRows(-160, 20, 8, 2.2), "neutral");
};
const smoke = (cam: CamInfo, t: number, out: Stage) => {
  const [rx, , rz] = ROOM;
  // passenger on the bench with a cigarette; the steward by the airlock door
  out.places.push(person(cam, R(60, PASSENGER, "pass"), rx + 0.9, 0, rz - 2.05, { side: false, mirror: false }, { mode: "sit", expr: "smile_closed", blink: lidAt(t, 60) }, {}));
  out.fx.push({ key: "cig", cw: 120, ch: 40, draw: fxCig, x: rx + 1.08, y: 1.2, z: rz - 1.95, w: 0.12, h: 0.04 });
  for (let n = 0; n < 2; n++) {
    const u = ((t * 0.5 + n * 0.5) % 1);
    const uu = q(u, 20);
    out.fx.push({ key: `breath${uu}`, cw: 300, ch: 300, draw: (p) => fxBreath(p, uu), x: rx + 1.16 + 0.1 * u, y: 1.25 + 0.5 * u, z: rz - 1.94, w: 0.35, h: 0.35, soft: true });
  }
  stand(cam, out, R(61, STEWARD, "steward"), rx - 1.75, 0, rz - 1.9, { expr: "stern", look: 1 });
  out.fx.push({ key: `lighter${t > W(104) - 0.1 ? 1 : 0}`, cw: 300, ch: 400, draw: (p) => fxLighter(p, t > W(104) - 0.1 ? 1 : 0), x: rx - 0.9, y: 1.4, z: rz - 2.46, w: 0.24, h: 0.32, glow: 1.0 });
};
const ropes = (cam: CamInfo, t: number, out: Stage) => {
  const look = t > W(112) ? -1 : 0, up = t > W(112) + 0.6 ? 0.9 : 0;
  groundCrew(cam, t, out, crewRows(-38, -14, 12), "nervous", 0);
  groundCrew(cam, t, out, crewRows(-38, 20, 12), "neutral", up);
  void look;
  // drizzle after the storms: a few streaks near the lens
  for (let i = 0; i < 24; i++) {
    const x = 14 + 18 * hh(i, 60), z = 30 + 14 * hh(i, 61), y = 8 - ((t * 9 + hh(i, 62) * 8) % 8);
    out.fx.push({ key: "streak", cw: 16, ch: 128, draw: (p) => p.stroke([[8, 8], [8, 120]], 6, "rgba(210,220,240,0.7)"), x, y, z, w: 0.04, h: 0.5, soft: true, rot: 0.15 });
  }
};
const flame = (cam: CamInfo, t: number, out: Stage, id: number) => fire(t, out, shipAt(id, t), sAt(id, t));
const fireWide = (cam: CamInfo, t: number, out: Stage, id: number) => {
  const P = shipAt(id, t), s = sAt(id, t);
  fire(t, out, P, s);
  crowd(cam, t, out, 40, 120, s > 2 ? "shock" : "neutral", 22, s > 2.5 ? 1 : 0);
  // three spectators close to the lens
  ([[78, 106], [81.5, 108], [75, 109]] as [number, number][]).forEach(([x, z], k) =>
    stand(cam, out, R(15 + k, FOLK[(k * 2) % 6], `f${(k * 2) % 6}`), x, 0, z, { expr: s > 2.3 ? "shock" : "neutral", up: s > 2.6 && k !== 1 ? 0.8 : undefined, look: -1 }, [W(130)]));
  // the ground crew scatters from under the ship
  const t0 = W(130) - 0.2;
  for (let k = 0; k < 14; k++) {
    const x0 = -60 + 30 * hh(k, 70), z0 = -10 + 30 * hh(k, 71), d = Math.max(0, t - t0);
    const dx = k % 2 ? 1 : 0.6, dz = k % 3 ? 0.8 : -0.4;
    walker(cam, out, R(320 + k, CREW[k % 6], `c${k % 6}`), x0 + dx * 5 * d, z0 + dz * 5 * d, dx, dz, d > 0 ? 5 : 0.01, d > 0 ? "shock" : "neutral");
  }
};
/** jumpers drop from the promenade windows once the burning hull is low; sailors run in to pull them out */
const escape = (cam: CamInfo, t: number, out: Stage, id: number) => {
  const P = shipAt(id, t), s = sAt(id, t);
  fire(t, out, P, s, 1.0);
  const tj = W(151) - 0.1;
  for (let k = 0; k < 6; k++) {
    const t0 = tj + k * 0.38, u = 0.6 + 0.012 * k;
    if (t < t0) continue;
    const w0 = hullPoint(shipAt(id, t0), u, -0.95, 1.02), h0 = Math.max(1, w0[1]), fallT = Math.sqrt(h0 / 4.9);
    const d = t - t0, who = R(400 + k, k % 3 === 1 ? PASSENGER : FOLK[(k + 3) % 6], k % 3 === 1 ? "pass" : `f${(k + 3) % 6}`);
    if (d < fallT) {
      const y = Math.max(0, h0 - 4.9 * d * d);
      out.places.push(person(cam, who, w0[0], y, w0[2] + 2 * d, { side: false, mirror: false }, { mode: "fall", expr: "shock", blink: 0 }, {}));
    } else {
      const r = d - fallT;
      walker(cam, out, who, w0[0] + 1.8 * r, w0[2] + 2 * fallT + 3.4 * r, 0.45, 1, 3.4, "dazed");
    }
  }
  // ground crew running IN toward the wreck
  const tr = W(158) - 0.1;
  for (let k = 0; k < 8; k++) {
    const d = Math.max(0, t - tr + 0.3 * hh(k, 80)), x = -112 + 10 * hh(k, 81) - 1.5 * d, z = 62 + 6 * hh(k, 82) - 4.8 * d;
    walker(cam, out, R(420 + k, CREW[k % 6], `c${k % 6}`), x, z, -0.3, -1, d > 0 ? 5 : 0.01, "stern");
  }
};
const memorial = (cam: CamInfo, t: number, out: Stage, id: number) => {
  fire(t, out, shipAt(id, t), sAt(id, t), 0.4);
  groundCrew(cam, t, out, [[10, 30], [13, 33], [16, 29], [8, 35]], "pained");
};
const newsreel = (cam: CamInfo, t: number, out: Stage, id: number) => {
  fire(t, out, shipAt(id, t), sAt(id, t));
  const [px, , pz] = CAMS_PLAT;
  for (let k = 0; k < 3; k++) {
    const x = px - 2.6 + k * 2.6, z = pz - 0.8;
    out.places.push(person(cam, R(500 + k, CAMERAMAN, "cam"), x, 2.25, z, { side: true, mirror: false }, {}, { mode: "stand", expr: k === 1 ? "shock" : "stern", blink: lidAt(t, 500 + k) }));
    const reel = q((t * 6 + k) % (Math.PI * 2), 8);
    out.fx.push({ key: `newscam${reel}`, cw: 400, ch: 600, draw: (p) => fxNewsCam(p, reel), x: x - 0.75, y: 2.25 + 0.75, z: z - 0.2, w: 1.0, h: 1.5 });
  }
  crowd(cam, t, out, -60, 0, "shock", 14, 1);
};
const today = (cam: CamInfo, t: number, out: Stage) => {
  // a kid with a balloon on the field, the blimp beyond
  out.places.push(person(cam, R(600, KID37, "kid"), 54, 0, 70, { side: false, mirror: false }, { mode: "stand", expr: "smile", look: -0.6, blink: lidAt(t, 600), up: 0.55 }, {}, 0.72));
  blob(out, 54, 0, 70, 0.72);
  const sway = Math.sin(t * 1.5) * 0.6;
  out.fx.push({ key: `balloonB${q(sway, 6)}`, cw: 200, ch: 600, draw: (p) => fxBalloon(p, "#3a7fd0", sway), x: 54.22, y: 1.91, z: 70.05, w: 0.6, h: 1.8 });
};

/** everything with a face in shot `id` at time t */
export const stage = (id: number, t: number, cam: CamInfo): Stage => {
  const out: Stage = { places: [], fx: [] };
  const s = SHOTS[id - 1];
  LNAME = s.light; T0 = t;
  findSun(cam, SUN);
  switch (s.set) {
    case "hook": hook(cam, t, out, id); break;
    case "hook2": hook2(cam, t, out, id); break;
    case "est": est(cam, t, out, id); break;
    case "balloon": balloon(cam, t, out); break;
    case "helium": helium(cam, t, out); break;
    case "depot": depot(cam, t, out); break;
    case "hydrogen": hydrogen(cam, t, out); break;
    case "smoke": smoke(cam, t, out); break;
    case "ropes": ropes(cam, t, out); break;
    case "flame": flame(cam, t, out, id); break;
    case "fire": fireWide(cam, t, out, id); break;
    case "escape": escape(cam, t, out, id); break;
    case "memorial": memorial(cam, t, out, id); break;
    case "newsreel": newsreel(cam, t, out, id); break;
    case "today": today(cam, t, out); break;
    default: break;
  }
  return out;
};
void fxBurst; void burst; void WE; void T_FLAME; void clamp01; void bodySide; void bodyFront;
export { FPS };
