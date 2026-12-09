// Our cast as lit flat sprites in the 3D world. Each frame every character asks for a drawing (a key + a draw call);
// the pool keeps one canvas per distinct drawing, so soldiers marching in step share canvases (7 head shapes x 4
// outfits). Characters are yaw-only billboards shaded by cardShade() (scene tint, bright floor, side gradient toward
// the sun, painted crescent in the drawing); standing ones get a soft multiply contact blob. Effects are unlit cards.
// Cards, effects and blobs live on the NOINK layer so the world ink pass never outlines their quads.
import * as THREE from "three";
import {
  Pen, bodyFront, bodySide, KID, fxBurst, fxCreak, fxShadow, fxContact, Outfit, Expr, FrontOpts, SideOpts,
  folk1518, TROFFEA, PHYSICIAN, councillor, MUSICIAN, PEASANT, fxHotBlood, fxRye, fxBowl, fxVitus, fxYawn, fxNote, fxDrum,
} from "./toon";
import {
  FPS, SHOTS, SID, V3, W, smooth, clamp01, STAGE, STAGE_Y, DOOR, LANE_Z, SHRINE, ROAD_Z, RYE, SQ, SQZ, T_OUT, T_DANCE, cartX, yawnAt,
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
const FOLK = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map((v) => folk1518(v));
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

// ---------------- dancing ----------------
/** a dancer in place: hopping on alternate feet, arms flung up in turn, the body rocking; `fr` = frenzy 0..1.
 *  Card quantised to 1/24 of the cycle so neighbours share canvases. */
const dancer = (cam: CamInfo, out: Stage, who: Role, x: number, z: number, fr: number, expr: Expr, y = 0, scale = 1, shadow = true) => {
  const sp = 1.2 + 0.5 * hh(who.i, 4), ph = q(((T0 * sp + hh(who.i, 5)) % 1), 24), two = Math.PI * 2;
  const hop = Math.max(0, Math.sin(two * ph * 2)) * 0.09 * fr;
  const armL = q(Math.sin(two * ph), 6), armR = q(Math.sin(two * ph + Math.PI), 6);
  const fo: FrontOpts = {
    mode: "march", phase: ph, expr, lift: 40 + 60 * fr, tilt: q(9 * fr * Math.sin(two * ph), 3), headTilt: q(-6 * fr * Math.sin(two * ph + 0.6), 3),
    up: armL > -0.2 ? armL : undefined, wave: armR > -0.2 ? armR : undefined, look: 0, blink: lidAt(T0, who.i),
  };
  out.places.push(person(cam, who, x, y + hop, z, { side: false, mirror: hh(who.i, 6) > 0.5 }, fo, {}, scale));
  if (shadow) blob(out, x, y, z, scale, 1 - 1.5 * hop);
};
/** someone collapsed on the cobbles: the sprawled card laid on its side */
const lying = (cam: CamInfo, out: Stage, who: Role, x: number, z: number, dir: number) => {
  const p = person(cam, who, x, 0, z, { side: false, mirror: dir < 0 }, { mode: "fall", expr: "dazed", blink: 0.5 }, {});
  p.roll = dir * (Math.PI / 2 - 0.08); p.y = 0.32;
  out.places.push(p);
  out.fx.push({ key: "blob|contact|lie", cw: 128, ch: 128, draw: (pp) => fxContact(pp, "#b9b2c8"), x, y: 0.02, z, w: 2.0, h: 0.8, flat: true, rot: 0 });
};
/** a crowd of dancers on a jittered grid inside a box, n of them, deterministic */
const crowd = (cam: CamInfo, out: Stage, n: number, x0: number, x1: number, z0: number, z1: number, base: number, fr: number, skip?: (x: number, z: number) => boolean) => {
  const exprs: Expr[] = ["dazed", "pained", "nervous", "shock", "dazed", "pained"];
  for (let k = 0; k < n; k++) {
    const x = x0 + (x1 - x0) * hh(base + k, 1), z = z0 + (z1 - z0) * hh(base + k, 2);
    if (skip && skip(x, z)) continue;
    dancer(cam, out, R(base + k, FOLK[(base + k) % FOLK.length], `f${(base + k) % FOLK.length}`), x, z, fr, exprs[k % exprs.length]);
  }
};
const onStage = (x: number, z: number) => Math.abs(x - STAGE[0]) < 5.2 && Math.abs(z - STAGE[2]) < 3.2;
const notes = (out: Stage, t: number, x: number, y: number, z: number, n = 3) => {
  for (let k = 0; k < n; k++) {
    const u = (t * 0.6 + k / n) % 1;
    out.fx.push({ key: `note${k % 2}`, cw: 220, ch: 220, draw: (p) => fxNote(p, k % 2, "#241726"), x: x + 0.6 * Math.sin(u * 6 + k), y: y + 1.6 * u, z, w: 0.42 * (1 - 0.3 * u), h: 0.42 * (1 - 0.3 * u), rot: 0.3 * Math.sin(u * 7) });
  }
};
/** the band on the stage: piper, drummer, second piper */
const band = (cam: CamInfo, out: Stage, t: number, playing: boolean) => {
  const [sx, , sz] = STAGE, y = STAGE_Y;
  const pk = q(0.5 + 0.3 * Math.sin(t * 9), 10), dk = q(Math.abs(Math.sin(t * Math.PI * 2.4)), 10);
  stand(cam, out, R(200, MUSICIAN[0], "m0"), sx - 2.2, y, sz - 0.6, playing ? { expr: "whistle", prop: ["pipe", pk], facing: 1 } : { expr: "nervous", look: -1 }, [], 1, false);
  stand(cam, out, R(201, MUSICIAN[1], "m1"), sx, y, sz - 1.0, playing ? { expr: "grin", prop: ["mallet", dk] } : { expr: "stern" }, [], 1, false);
  out.fx.push({ key: "drum", cw: 260, ch: 260, draw: fxDrum, x: sx + 0.35, y: y + 0.42, z: sz - 0.62, w: 0.8, h: 0.8 });
  stand(cam, out, R(202, MUSICIAN[2], "m2"), sx + 2.2, y, sz - 0.6, playing ? { expr: "whistle", prop: ["pipe", q(1 - pk, 10)], facing: -1 } : { expr: "nervous" }, [], 1, false);
  if (playing) notes(out, t, sx, y + 2.6, sz - 0.4);
};

// ---- the scenes ----
const hook = (cam: CamInfo, t: number, out: Stage) => {
  crowd(cam, out, 46, -16, 16, -2, 14, 300, 1, onStage);
  band(cam, out, t, true);
};
/** est: an ordinary market day, people strolling across the square */
const est = (cam: CamInfo, t: number, out: Stage) => {
  for (let k = 0; k < 16; k++) {
    const dir = k % 2 ? 1 : -1, z = -16 + 32 * hh(k, 7), x = -18 + 36 * hh(k, 8) + dir * 1.1 * (t - W(13));
    walker(cam, out, R(400 + k, FOLK[k % FOLK.length], `f${k % FOLK.length}`), x, z, dir, 0, 1.1, "neutral");
  }
};
/** Troffea steps out of her door into the lane and starts dancing; the neighbours stare */
const troffea = (cam: CamInfo, t: number, out: Stage) => {
  const who = R(1, TROFFEA, "troffea");
  if (t < T_OUT) stand(cam, out, who, DOOR[0], 0, DOOR[2] + 0.4, { expr: "neutral" });
  else if (t < T_DANCE) walker(cam, out, who, DOOR[0], DOOR[2] + 0.4 + Math.min(1.8, 1.0 * (t - T_OUT)), 0, 1, 1.0, "neutral");
  else dancer(cam, out, who, DOOR[0], DOOR[2] + 2.2, smooth((t - T_DANCE) / 0.6), t > W(33) ? "dazed" : "nervous");
  const after = t >= T_DANCE;
  stand(cam, out, R(2, FOLK[2], "f2"), 45.2, 0, -0.6, { expr: after ? "shock" : "neutral", look: -1, facing: -1 }, [T_DANCE]);
  stand(cam, out, R(3, FOLK[5], "f5"), 37.4, 0, 1.6, { expr: after ? "nervous" : "smile", look: 1, facing: 1 }, [T_DANCE]);
};
/** join: a handful in the lane; then the square full on "By August" */
const join = (cam: CamInfo, t: number, out: Stage) => {
  if (t < W(44) - 0.1) {
    dancer(cam, out, R(1, TROFFEA, "troffea"), DOOR[0], DOOR[2] + 2.2, 1, "dazed");
    const spots: [number, number][] = [[43.5, -0.6], [38.6, -1.2], [45.6, 1.2], [36.0, 1.0], [47.4, -1.8], [40.4, 2.2], [34.0, -1.6]];
    spots.forEach(([x, z], k) => { if (t > W(40) - 0.4 + 0.12 * k) dancer(cam, out, R(10 + k, FOLK[k + 1], `f${k + 1}`), x, z, 1, k % 2 ? "pained" : "dazed"); });
  } else crowd(cam, out, 120, -20, 20, -18, 18, 500, 1, onStage);
};
/** the physician holds up his flask: hot blood */
const doctor = (cam: CamInfo, t: number, out: Stage) => {
  const k = q(smooth((t - W(51)) / 0.4), 10);
  stand(cam, out, R(50, PHYSICIAN, "doc"), 5, 0, 8.2, { expr: t > W(52) - 0.1 ? "stern" : "neutral", prop: ["flask", 0.15 + 0.2 * k], facing: -1 }, [W(52)]);
  crowd(cam, out, 26, -4, 6, -1, 5.5, 600, 1, onStage);
  if (t > W(52) - 0.1) {
    const u = q(clamp01((t - W(52) + 0.1) / 0.25), 10), tt = q(t % 1, 12);
    out.fx.push({ key: `hot${u}|${tt}`, cw: 400, ch: 400, draw: (p) => fxHotBlood(p, tt), x: 3.95, y: 2.55, z: 8.6, w: 0.85 * (0.4 + 0.6 * u), h: 0.85 * (0.4 + 0.6 * u) });
  }
};
/** the council on the town hall steps: the cure is more dancing */
const council = (cam: CamInfo, t: number, out: Stage) => {
  const go = t > W(57) - 0.07;
  const y = 0.6;
  stand(cam, out, R(60, councillor(0), "c0"), 0, y, -SQZ + 0.6, go ? { expr: "grin", up: 0.9, wave: 0.9 } : { expr: "stern", point: 0.4 }, [W(57)]);
  stand(cam, out, R(61, councillor(1), "c1"), -1.6, y, -SQZ + 0.4, { expr: go ? "smile_closed" : "neutral", facing: 1 }, [W(57)]);
  stand(cam, out, R(62, councillor(2), "c2"), 1.7, y, -SQZ + 0.4, { expr: go ? "grin" : "stern", facing: -1 }, [W(57)]);
};
/** the stage: the band plays, dancers in front */
const stageScene = (cam: CamInfo, t: number, out: Stage) => {
  band(cam, out, t, true);
  crowd(cam, out, 40, -9, 9, -3.4, 8, 700, 1, onStage);
};
/** advert: the square fills, people streaming in from the lane */
const advert = (cam: CamInfo, t: number, out: Stage) => {
  band(cam, out, t, true);
  crowd(cam, out, 110, -20, 20, -18, 18, 800, 1, onStage);
  for (let k = 0; k < 14; k++) {
    const x = 34 - 1.6 * ((t - W(73)) + 4 * hh(k, 9)) * 1.4, z = -3 + 6 * hh(k, 10);
    if (x > 18) walker(cam, out, R(900 + k, FOLK[k % FOLK.length], `f${k % FOLK.length}`), x, z, -1, 0, 1.6, "nervous");
  }
};
/** collapse: evening, dancers down on the cobbles, a few still going */
const collapse = (cam: CamInfo, t: number, out: Stage) => {
  const lie: [number, number, number][] = [[1.6, 4.2, 1], [-1.4, 2.6, -1], [3.8, 1.4, -1], [-3.6, 5.6, 1], [0.6, -0.2, 1], [-5.4, 1.6, -1]];
  lie.forEach(([x, z, d], k) => lying(cam, out, R(1000 + k, FOLK[(k * 3) % FOLK.length], `f${(k * 3) % FOLK.length}`), x, z, d));
  crowd(cam, out, 14, -8, 8, -2, 6, 1100, 0.6, (x, z) => onStage(x, z) || lie.some(([lx, lz]) => Math.hypot(lx - x, lz - z) < 1.6));
};
/** ban: musicians carry their instruments off; a councillor shows the decree */
const ban = (cam: CamInfo, t: number, out: Stage) => {
  const dt = t - W(99);
  walker(cam, out, R(200, MUSICIAN[0], "m0"), -1.2 - 1.1 * dt, -3.2, -1, 0, 1.1, "nervous");
  walker(cam, out, R(202, MUSICIAN[2], "m2"), 0.4 - 1.0 * dt, -2.4, -1, 0, 1.0, "stern");
  stand(cam, out, R(61, councillor(1), "c1"), 3.6, 0, -1.4, { expr: "stern", prop: ["scroll", 0.2], facing: -1 }, [W(102)]);
  out.fx.push({ key: "drum", cw: 260, ch: 260, draw: fxDrum, x: 0.4, y: STAGE_Y + 0.35, z: STAGE[2] - 0.6, w: 0.7, h: 0.7 });
};
/** cart: two carters pull the cart; dancers ride in it, twitching */
const cart = (cam: CamInfo, t: number, out: Stage) => {
  const x = cartX(t);
  if (t < W(111) - 0.1) {
    walker(cam, out, R(70, PEASANT, "peasant"), x - 2.4, ROAD_Z - 0.5, -1, 0, 2.2, "stern");
    walker(cam, out, R(71, folk1518(4), "f4"), x - 2.4, ROAD_Z + 0.6, -1, 0, 2.2, "nervous");
    for (let k = 0; k < 3; k++) {
      const tw = q(Math.sin(t * 7 + k * 2), 6);
      stand(cam, out, R(72 + k, FOLK[k * 2 + 1], `f${k * 2 + 1}`), x + 0.1 + 0.55 * (k - 1), 0.55, ROAD_Z + 0.2 * (k - 1), { expr: "dazed", up: tw > 0 ? tw : undefined, tilt: 6 * tw }, [], 0.92, false);
    }
  } else {
    for (let k = 0; k < 5; k++) walker(cam, out, R(72 + k, FOLK[k * 2 + 1], `f${k * 2 + 1}`), SHRINE[0] - 14 + 1.0 * (t - W(111)) + 1.4 * k, SHRINE[2] + 13 - 0.9 * k, 1, -0.6, 0.9, "dazed");
  }
};
/** over: in front of the chapel the dancers stand still at last */
const over = (cam: CamInfo, t: number, out: Stage) => {
  const sp: [number, number, Expr][] = [[-1.6, 4.4, "relief"], [0.2, 5.2, "smile_closed"], [1.8, 4.2, "relief"], [-0.6, 6.4, "neutral"], [1.0, 6.9, "smile"]];
  sp.forEach(([dx, dz, e], k) => stand(cam, out, R(72 + k, FOLK[k * 2 + 1], `f${k * 2 + 1}`), SHRINE[0] + dx, 0, SHRINE[2] + dz, { expr: e, facing: dx < 0 ? 1 : -1 }, [W(117)]));
};
/** ergot: the rye ear with its dark spurs; then the peasant who can't get up */
const ergot = (cam: CamInfo, t: number, out: Stage) => {
  if (t < W(129) - 0.1) {
    out.fx.push({ key: "rye", cw: 600, ch: 1000, draw: fxRye, x: RYE[0] - 0.2, y: 1.0, z: RYE[2] - 0.4, w: 0.66, h: 1.1 });
    return;
  }
  const tries = t > W(136) - 0.1, k = tries ? Math.sin(Math.min(1, (t - W(136)) / 0.9) * Math.PI) : 0;
  const p = person(cam, R(80, PEASANT, "peasant"), RYE[0] - 7.4, 0, RYE[2] - 1.0, { side: false, mirror: false },
    { mode: k > 0.5 ? "stand" : "sit", expr: k > 0.2 ? "pained" : "dazed", tilt: q(-8 + 6 * k, 4), blink: lidAt(t, 80) }, {});
  out.places.push(p); blob(out, RYE[0] - 7.4, 0, RYE[2] - 1.0);
};
/** mind: thin, tired townsfolk; bowls, the saint; then the yawn ripple along a row of six */
const mind = (cam: CamInfo, t: number, out: Stage) => {
  if (t < W(164) - 0.1) {
    const sp: [number, number, Expr][] = [[-4.6, 6.2, "nervous"], [-2.8, 7.4, "pained"], [-1.0, 6.0, "nervous"], [-3.6, 4.4, "stern"], [-0.4, 4.0, "nervous"]];
    sp.forEach(([x, z, e], k) => stand(cam, out, R(1200 + k, FOLK[(k + 2) % FOLK.length], `f${(k + 2) % FOLK.length}`), x, 0, z, { expr: e, look: k % 2 ? 1 : -1 }));
    if (t > W(149) - 0.1) out.fx.push({ key: "bowl", cw: 400, ch: 300, draw: fxBowl, x: -2.0, y: 0.14, z: 8.2, w: 0.6, h: 0.45 });
    if (t > W(156) - 0.1) out.fx.push({ key: "vitus", cw: 400, ch: 540, draw: fxVitus, x: -5.6, y: 2.4, z: 3.0, w: 1.0, h: 1.35 });
    return;
  }
  for (let k = 0; k < 6; k++) {
    const x = -11.4 + 1.12 * k, z = 6.5 + 0.25 * Math.sin(k * 2.1), y0 = yawnAt(k), yawn = t >= y0 && t < y0 + 0.9;
    stand(cam, out, R(1300 + k, FOLK[(k + 4) % FOLK.length], `f${(k + 4) % FOLK.length}`), x, 0, z, { expr: yawn ? "yawn" : t >= y0 ? "dazed" : "neutral", up: yawn ? 0.6 : undefined, look: t >= y0 ? 0 : -1 }, []);
    if (yawn) { const u = q((t - y0) / 0.9, 10); out.fx.push({ key: `yawn${u}`, cw: 300, ch: 220, draw: (p) => fxYawn(p, u), x: x + 0.05, y: 2.25 + 0.15 * u, z: z + 0.05, w: 0.5, h: 0.36, soft: true }); }
  }
};
const mpi = (cam: CamInfo, t: number, out: Stage) => {
  band(cam, out, t, true);
  crowd(cam, out, 130, -21, 21, -19, 19, 1400, 1, onStage);
};
const bandEnd = (cam: CamInfo, t: number, out: Stage) => {
  band(cam, out, t, true);
  crowd(cam, out, 70, -14, 14, -3.4, 16, 1600, 1, onStage);
};

/** everything with a face in shot `id` at time t */
export const stage = (id: number, t: number, cam: CamInfo): Stage => {
  const out: Stage = { places: [], fx: [] };
  const s = SHOTS[id - 1];
  LNAME = s.light; T0 = t;
  findSun(cam, SUN);
  switch (s.set) {
    case "hook": hook(cam, t, out); break;
    case "est": est(cam, t, out); break;
    case "troffea": troffea(cam, t, out); break;
    case "join": join(cam, t, out); break;
    case "doctor": doctor(cam, t, out); break;
    case "council": council(cam, t, out); break;
    case "stage": stageScene(cam, t, out); break;
    case "advert": advert(cam, t, out); break;
    case "collapse": collapse(cam, t, out); break;
    case "ban": ban(cam, t, out); break;
    case "cart": cart(cam, t, out); break;
    case "over": over(cam, t, out); break;
    case "ergot": ergot(cam, t, out); break;
    case "mind": mind(cam, t, out); break;
    case "mpi": mpi(cam, t, out); break;
    case "band": bandEnd(cam, t, out); break;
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
