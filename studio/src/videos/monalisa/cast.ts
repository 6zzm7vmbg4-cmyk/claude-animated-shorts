// Our cast as lit flat sprites in the 3D world. Each frame every character asks for a drawing (a key + a draw call);
// the pool keeps one canvas per distinct drawing, so soldiers marching in step share canvases (7 head shapes x 4
// outfits). Characters are yaw-only billboards shaded by cardShade() (scene tint, bright floor, side gradient toward
// the sun, painted crescent in the drawing); standing ones get a soft multiply contact blob. Effects are unlit cards.
// Cards, effects and blobs live on the NOINK layer so the world ink pass never outlines their quads.
import * as THREE from "three";
import {
  Pen, bodyFront, bodySide, fxBurst, fxCreak, fxShadow, fxContact, Outfit, Expr, FrontOpts, SideOpts,
  PERUGGIA, PERUGGIA_HID, PERUGGIA_SUIT, PLUMBER, GENDARME, PICASSO as PICASSO_O, DEALER as DEALER_O, GUARD, visitor,
  fxNews, fxHeads, fxPane, fxQuery, fxFlash,
} from "./toon";
import {
  FPS, SHOTS, SID, V3, W, smooth, clamp01, MONA, GX, PERU_HIDE, PERU_WHO, PERU_LIFT, PERU_TOP, PERU_DOOR, FRAME_STEP, COP, PICASSO,
  PERU_ROOM, PERU_FLO, DEALER, DESK, SX, STAIR_Y, DOOR_Z, T_LIFT, T_KNOB, T_DOOR_OPEN, T_HEADS, T_SMOCK, T_PEEK, T_LID, T_LID_F, stepTop, LOUVRE_Z,
} from "./story";
import { LIGHTS, LightName } from "./lights";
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
let LNAME: LightName = "day";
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
const CONTACT: Record<LightName, [number, number, number]> = { day: [0.2, 0.21, 0.33], golden: [0.24, 0.2, 0.33], night: [0.3, 0.3, 0.45] };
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
const VIS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((v) => visitor(v));
const vis = (i: number) => R(200 + i, VIS[i % 12], `v${i % 12}`);
const PERU = R(1, PERUGGIA, "peru"), PERU_H = R(1, PERUGGIA_HID, "peruH"), PERU_S = R(1, PERUGGIA_SUIT, "peruS");
const [MX, , MZ] = MONA;

/** a crowd packed in front of the Mona wall (1914: pressing to see her; 1911: staring at the empty hooks) */
const crowd = (cam: CamInfo, t: number, out: Stage, n: number, gone: boolean) => {
  for (let k = 0; k < n; k++) {
    const row = Math.floor(k / 4), col = k % 4, side = col < 2 ? -1 : 1;
    const x = MX + side * (0.75 + (col % 2) * 0.85 + row * 0.3) + 0.15 * (hh(k, 1) - 0.5), z = MZ + 1.5 + row * 0.95 + 0.25 * hh(k, 2);
    const sway = 0.03 * Math.sin(t * 1.3 + k);
    const expr: Expr = gone ? (["shock", "dazed", "nervous", "neutral"] as Expr[])[k % 4] : (["smile", "relief", "grin", "smile_closed"] as Expr[])[k % 4];
    stand(cam, out, vis(k), x + sway, 0, z, { expr, look: x > MX ? -1 : 1, up: !gone && k % 4 === 1 ? 0.5 : undefined, point: gone && k % 5 === 3 ? 1 : undefined, facing: x > MX ? -1 : 1 });
  }
};
/** hook / famous (1914): the crowd, a guard by the wall, camera flashes */
const famous = (cam: CamInfo, t: number, out: Stage) => {
  crowd(cam, t, out, 12, false);
  stand(cam, out, R(300, GUARD, "guard"), MX + 1.25, 0, MZ + 0.75, { expr: "stern", facing: -1 });
  for (let k = 0; k < 3; k++) {
    const t0 = 0.4 + k * 1.1 + 0.3 * hh(k, 4), u = ((t - t0) % 3.3) / 0.25;
    if (t < t0 || u < 0 || u >= 1) continue;
    const q2 = q(u, 8);
    out.fx.push({ key: `flash${q2}`, cw: 400, ch: 400, draw: (p) => fxFlash(p, q2), x: MX - 1.4 + 1.4 * k, y: 2.3, z: MZ + 2.8 + 0.3 * k, w: 0.7, h: 0.7, soft: true });
  }
};
/** gallery (1911): visitors stroll past her toward the big pictures */
const gallery = (cam: CamInfo, t: number, out: Stage) => {
  const st: [number, number, number, number][] = [[GX - 2.5, -4.6, 1, 0.75], [GX + 3.4, -3.8, -1, 0.65], [GX - 4.6, -2.4, 1, 0.6], [GX + 1.0, -1.6, -1, 0.7]];
  st.forEach(([x0, z, d, v], k) => walker(cam, out, vis(k + 2), x0 + d * v * (t - W(14)), z, d, 0, v, k % 2 ? "smile" : "neutral", { look: d }));
  stand(cam, out, vis(7), GX - 4.0, 0, -5.2, { expr: "grin", look: -1, point: 1, facing: -1 });
  stand(cam, out, vis(9), GX - 3.4, 0, -5.4, { expr: "smile_closed", facing: -1 });
};
/** hide (night): Peruggia peeking out of the storeroom */
const hide = (cam: CamInfo, t: number, out: Stage) => {
  const k = smooth((t - T_PEEK - 0.2) / 0.6);
  stand(cam, out, PERU, PERU_HIDE[0] - 0.2 * k, 0, PERU_HIDE[2] + 0.05, { expr: "nervous", look: -1, facing: -1 }, [], 1, false);
};
/** who (1910): the glazier fitting the glass case */
const who = (cam: CamInfo, t: number, out: Stage) => {
  stand(cam, out, PERU, PERU_WHO[0], 0, PERU_WHO[2], { expr: "smile", look: -1, hold: 0.2, facing: -1 });
  out.fx.push({ key: "pane", cw: 400, ch: 500, draw: fxPane, x: PERU_WHO[0] - 0.05, y: 1.15, z: PERU_WHO[2] + 0.28, w: 0.55, h: 0.7, soft: true });
};
/** theft (Monday): the empty gallery, then him lifting her off the wall */
const theft = (cam: CamInfo, t: number, out: Stage) => {
  if (t < W(51) - 0.2) {
    const k = smooth((t - W(48)) / 1.2);
    if (k > 0) stand(cam, out, PERU, GX + 2.95 - 0.8 * k, 0, -6.9 + 0.6 * k, { expr: "nervous", look: -1, facing: -1 }, [], 1, true);
    return;
  }
  const k = smooth((t - T_LIFT) / 0.9);
  stand(cam, out, PERU, PERU_LIFT[0], 0, PERU_LIFT[2], { expr: k > 0.5 ? "grin" : "nervous", point: k > 0.6 ? 0.6 : undefined, up: k <= 0.6 ? 1 : undefined, wave: k <= 0.6 ? 1 : undefined, look: 1 }, [T_LIFT + 0.5]);
};
/** frame: he leaves the frame and the glass case on the stairs */
const frameShot = (cam: CamInfo, t: number, out: Stage) => {
  const x = FRAME_STEP[0] - 0.75, z = FRAME_STEP[2] + 0.45;
  stand(cam, out, PERU, x, stepTop(z), z, { expr: "whistle", hold: 0.25, look: 1 });
};
/** stairs: at the top with the panel; the panel close; then it under his smock */
const stairs = (cam: CamInfo, t: number, out: Stage) => {
  const hid = t >= T_SMOCK + 0.12;
  stand(cam, out, hid ? PERU_H : PERU, PERU_TOP[0], PERU_TOP[1], PERU_TOP[2], {
    expr: t < W(76) - 0.1 ? "nervous" : hid ? "grin" : "smile", hold: hid ? 0.55 : 0.25, look: hid ? 0 : 1,
  }, [T_SMOCK + 0.12]);
  if (hid) out.fx.push({ key: "bulge", cw: 400, ch: 520, draw: bulge, x: PERU_TOP[0], y: PERU_TOP[1] + 0.98, z: PERU_TOP[2] + 0.12, w: 0.42, h: 0.55 });
  if (t >= W(64) && t < W(76) - 0.2) {
    const u = q(clamp01((t - W(64)) / 0.4), 10);
    out.fx.push({ key: `query${u}`, cw: 300, ch: 300, draw: fxQuery, x: PERU_TOP[0] + 0.3, y: 2.25 + 0.1 * u, z: PERU_TOP[2], w: 0.45 * u, h: 0.45 * u });
  }
};
/** door: the knob comes off; the plumber comes down and opens it */
const door = (cam: CamInfo, t: number, out: Stage) => {
  const yb = STAIR_Y, open = t >= T_DOOR_OPEN;
  stand(cam, out, PERU_H, PERU_DOOR[0], yb, PERU_DOOR[2], { expr: t < T_KNOB ? "nervous" : open ? "relief" : "shock", look: t > W(92) ? -1 : 0, point: undefined, hold: t < T_KNOB ? undefined : 0.5 }, [T_KNOB, T_DOOR_OPEN]);
  const tin = W(93) - 0.4;
  if (t >= tin) {
    const k = smooth((t - tin) / 1.2), x = SX - 0.4, z = DOOR_Z + 3.4 - 2.0 * k;
    if (k < 1) walker(cam, out, R(310, PLUMBER, "plumber"), x, z, 0, -1, 1.2, "whistle", {}, yb);
    else stand(cam, out, R(310, PLUMBER, "plumber"), x, yb, z, { expr: t > T_DOOR_OPEN + 0.3 ? "smile" : "neutral", point: t > T_DOOR_OPEN - 0.4 ? 1 : undefined, facing: 1 });
  }
};
/** news: the quay; a newsboy and readers, front pages tumbling through the air */
const news = (cam: CamInfo, t: number, out: Stage) => {
  const t0 = W(99);
  stand(cam, out, R(320, visitor(4), "v4"), 7.3, 0, 2.2, { expr: "shock", up: 0.8, facing: -1 });
  stand(cam, out, R(321, visitor(1), "v1"), 8.9, 0, 1.6, { expr: "shock", wave: 1 });
  stand(cam, out, R(322, visitor(6), "v6"), 6.0, 0, 3.6, { expr: "nervous", hold: 0.2 });
  for (let k = 0; k < 6; k++) {
    const u = (t - t0 + k * 0.37) * 0.55, x = 8.4 + 2.4 * (hh(k, 1) - 0.5) + 1.2 * u, y = 4.0 - 2.0 * u + 0.4 * Math.sin(u * 5 + k), z = 1.2 + 2.0 * (hh(k, 2) - 0.5) - 1.5 * u;
    if (y < 0.4) continue;
    out.fx.push({ key: `news${k % 3}`, cw: 600, ch: 800, draw: (p) => fxNews(p, k % 3), x, y, z, w: 0.75, h: 1.0, rot: 0.6 * Math.sin(u * 3 + k) });
  }
  void LOUVRE_Z;
};
/** police: the gendarme at his desk, Picasso; the stone heads on "bought" */
const police = (cam: CamInfo, t: number, out: Stage) => {
  stand(cam, out, R(330, GENDARME, "gendarme"), COP[0], 0, COP[2], { expr: t >= T_HEADS ? "grin" : "stern", point: t >= T_HEADS + 0.2 ? 1 : undefined, facing: 1, look: 1 }, [T_HEADS]);
  const e: Expr = t < W(112) ? "nervous" : t < W(114) - 0.1 ? "shock" : t < W(119) - 0.1 ? "relief" : t < T_HEADS ? "nervous" : "shock";
  stand(cam, out, R(331, PICASSO_O, "picasso"), PICASSO[0], 0, PICASSO[2], { expr: e, look: -1, facing: -1, up: t >= T_HEADS ? 1 : undefined, wave: t >= T_HEADS ? 1 : undefined }, [W(112), W(114), T_HEADS]);
  if (t >= T_HEADS) {
    const u = smooth((t - T_HEADS) / 0.2);
    out.fx.push({ key: "heads", cw: 560, ch: 500, draw: fxHeads, x: DESK[0] + 0.2, y: 0.78 + 0.24 * u + 0.15 * (1 - u), z: DESK[2] + 0.15, w: 0.56, h: 0.5 });
    burst(out, t, T_HEADS, DESK[0] + 0.2, 1.05, DESK[2] + 0.2, 0.9, 5 / FPS);
  }
};
/** trunk: in his room in Paris; the lid opens on "trunk" */
const trunk = (cam: CamInfo, t: number, out: Stage) => {
  stand(cam, out, PERU, PERU_ROOM[0], 0, PERU_ROOM[2], { expr: t >= T_LID ? "grin" : "whistle", look: 1, facing: 1 }, [T_LID]);
};
/** florence: he opens the trunk for the dealer */
const florence = (cam: CamInfo, t: number, out: Stage) => {
  stand(cam, out, PERU_S, PERU_FLO[0], 0, PERU_FLO[2], { expr: "grin", look: 1, facing: 1, point: t >= T_LID_F ? 1 : undefined }, [T_LID_F]);
  stand(cam, out, R(340, DEALER_O, "dealer"), DEALER[0], 0, DEALER[2], { expr: t >= T_LID_F + 0.3 ? "shock" : "neutral", look: -1, facing: -1 }, [T_LID_F + 0.3]);
};
/** the panel's corners pressing through the smock */
const bulge = (p: Pen) => {
  p.stroke([[60, 120], [40, 40], [130, 60]], 9, "rgba(36,23,38,0.55)");
  p.stroke([[340, 120], [360, 40], [270, 60]], 9, "rgba(36,23,38,0.55)");
  p.stroke([[60, 400], [40, 480], [130, 460]], 9, "rgba(36,23,38,0.55)");
  p.stroke([[340, 400], [360, 480], [270, 460]], 9, "rgba(36,23,38,0.55)");
};
/** wink: him at the open courtyard door, the panel under his smock */
const wink = (cam: CamInfo, t: number, out: Stage) => {
  const w = t >= W(181) - 0.05 && t < W(181) + 0.5;
  stand(cam, out, PERU_H, PERU_DOOR[0], STAIR_Y, PERU_DOOR[2] - 0.1, { expr: w ? "laugh" : "smile", hold: 0.55, look: 0 });
  out.fx.push({ key: "bulge", cw: 400, ch: 520, draw: bulge, x: PERU_DOOR[0], y: STAIR_Y + 0.98, z: PERU_DOOR[2] + 0.02, w: 0.42, h: 0.55 });
};

/** everything with a face in shot `id` at time t */
export const stage = (id: number, t: number, cam: CamInfo): Stage => {
  const out: Stage = { places: [], fx: [] };
  const s = SHOTS[id - 1];
  LNAME = s.light; T0 = t;
  findSun(cam, SUN);
  switch (s.set) {
    case "hook": case "famous": famous(cam, t, out); break;
    case "gallery": gallery(cam, t, out); break;
    case "hide": hide(cam, t, out); break;
    case "who": who(cam, t, out); break;
    case "theft": theft(cam, t, out); break;
    case "frame": frameShot(cam, t, out); break;
    case "stairs": stairs(cam, t, out); break;
    case "door": door(cam, t, out); break;
    case "news": news(cam, t, out); break;
    case "police": police(cam, t, out); break;
    case "trunk": trunk(cam, t, out); break;
    case "florence": florence(cam, t, out); break;
    case "hooks": crowd(cam, t, out, 12, true); break;
    case "wink": wink(cam, t, out); break;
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
