// Our cast as lit flat sprites in the 3D world. Each frame every character asks for a drawing (a key + a draw call);
// the pool keeps one canvas per distinct drawing, so soldiers marching in step share canvases (7 head shapes x 4
// outfits). Characters are yaw-only billboards shaded by cardShade() (scene tint, bright floor, side gradient toward
// the sun, painted crescent in the drawing); standing ones get a soft multiply contact blob. Effects are unlit cards.
// Cards, effects and blobs live on the NOINK layer so the world ink pass never outlines their quads.
import * as THREE from "three";
import {
  Pen, bodyFront, bodySide, fxBurst, fxPuff, fxShadow, fxContact, Outfit, Expr, FrontOpts, SideOpts,
  CAPTAIN, VOIGT, grenadier, MAYOR, CLERK, POLICE, DEALER, CELLMATE, KAISER_O, PORTER, HIVIS, folk1906,
  fxCash, fxReceipt, fxBoard, fxUniform, fxBars, fxQuestion,
} from "./toon";
import {
  FPS, SHOTS, W, TABLE, BOARD, OFFICE, JUNK, SQUAD_X, PLAT_Y, PRISON, WAX, KAISER, LUX, DOOR,
  hookCaptX, squadX, prussiaX, vestPos, t0Of, smooth, clamp01,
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
export type FxPlace = { key: string; cw: number; ch: number; draw: (p: Pen) => void; x: number; y: number; z: number; w: number; h: number; flat?: boolean; tiltX?: number; rot?: number; soft?: boolean; yaw?: number };
/** sun = world direction TOWARD the sun (optional: when absent the scene's shadow-casting light is used) */
export type CamInfo = { pos: THREE.Vector3; right: THREE.Vector3; sun?: THREE.Vector3 };

const hh = (i: number, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
const q = (v: number, n = 120) => Math.round(v * n) / n;
const FOLK = [0, 1, 2, 3, 4, 5].map((v) => folk1906(v));
const GREN = [0, 1, 2, 3].map((v) => grenadier(v));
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

/** a one-off pop of dust (vanishing, changing clothes) */
const puff = (out: Stage, t: number, t0: number, x: number, y: number, z: number, size: number, dur = 0.5) => {
  if (t < t0 || t >= t0 + dur) return;
  const u = q((t - t0) / dur, 20);
  out.fx.push({ key: `puff${u}`, cw: 400, ch: 400, draw: (p) => fxPuff(p, u), x, y, z, w: size, h: size, soft: true });
};
const pop = (t: number, t0: number, d = 0.25) => smooth((t - t0) / d);
const G = (k: number) => R(200 + k, GREN[k % 4], `g${k % 4}`);
const CAP = (i = 1) => R(i, CAPTAIN, "capt");
const VO = (i = 2) => R(i, VOIGT, "voigt");

// ---- the scenes ----
/** hook: the captain marching his squad past the town hall; townsfolk watch from the far sidewalk */
const hook = (cam: CamInfo, t: number, out: Stage) => {
  const cx = hookCaptX(t);
  walker(cam, out, CAP(), cx, 1.0, 1, 0, 1.25, "stern", { mode: "march" });
  for (let k = 0; k < 10; k++) {
    const row = Math.floor(k / 2), z = k % 2 ? 1.7 : 0.3;
    walker(cam, out, G(k), cx - 1.9 - 1.3 * row, z, 1, 0, 1.25, "neutral", { mode: "march" });
  }
  [[2.5, 6.7, 0], [5.0, 6.9, 1], [7.4, 6.6, 3]].forEach(([x, z, v], k) =>
    stand(cam, out, R(40 + k, FOLK[v], `f${v}`), x, 0, z, { expr: k === 1 ? "shock" : "neutral", look: -1 }));
};
/** voigt: the clerk in the police office door refuses him papers */
const voigt = (cam: CamInfo, t: number, out: Stage) => {
  const no = t >= W(25) - LEAD;
  stand(cam, out, VO(), OFFICE[0] - 0.45, 0, OFFICE[2] + 1.7, { expr: no ? "nervous" : "neutral", facing: 1, look: 1 }, [W(25)]);
  const shake = no && t < W(29) + 0.6 ? q(7 * Math.sin((t - W(25)) * 14), 4) : 0;
  stand(cam, out, R(3, CLERK, "clerk"), OFFICE[0] + 0.5, 0, OFFICE[2] + 0.7, { expr: "stern", facing: -1, headTilt: shake, hold: t >= W(27) - LEAD ? "refused" : undefined }, [W(25)]);
};
/** junk: the uniform on the dealer's rail; Voigt buys it */
const junk = (cam: CamInfo, t: number, out: Stage) => {
  const bought = t >= W(36) - LEAD;
  if (!bought) out.fx.push({ key: "uniform", cw: 600, ch: 760, draw: fxUniform, x: JUNK[0] + 1.0, y: 1.42, z: JUNK[2] - 0.32, w: 0.78, h: 0.99 });
  stand(cam, out, R(4, DEALER, "dealer"), JUNK[0] + 1.95, 0, JUNK[2] - 0.75, { expr: t >= W(32) ? "grin" : "smile", facing: -1, hold: t >= W(32) ? "bag" : undefined }, [W(32)]);
  stand(cam, out, VO(), JUNK[0] + 0.05, 0, JUNK[2] - 1.3, { expr: bought ? "grin" : "neutral", facing: 1, look: 1, hold: bought ? "uniform" : undefined, wave: !bought && t >= W(32) - LEAD ? 0.2 : undefined }, [W(36)]);
};
/** squad: six grenadiers marching, the captain halts them and takes command; they salute */
const squad = (cam: CamInfo, t: number, out: Stage) => {
  const halt = t >= W(42) + 0.1, sal = smooth((t - W(49) + LEAD) / 0.25);
  for (let k = 0; k < 6; k++) {
    const row = Math.floor(k / 2), z = k % 2 ? 1.5 : 0.2, x = squadX(t) + 1.3 * row;
    if (!halt) walker(cam, out, G(k + 10), x, z, -1, 0, 1.4, "neutral", { mode: "march" });
    else stand(cam, out, G(k + 10), x, 0, z, { expr: "neutral", look: -1, salute: sal > 0 ? q(sal, 10) : undefined });
  }
  const stop = t >= W(42) - LEAD && t < W(49) - LEAD;
  stand(cam, out, CAP(), SQUAD_X - 1.7, 0, 0.9, { expr: "stern", facing: 1, up: stop ? 1 : undefined, point: t >= W(49) - LEAD ? q(smooth((t - W(49) + LEAD) / 0.3), 10) : undefined }, [W(42)]);
};
/** train: on the platform; a beer for everyone */
const train = (cam: CamInfo, t: number, out: Stage) => {
  const beer = t >= W(64) - LEAD;
  for (let k = 0; k < 6; k++) {
    const x = 77.6 + 1.25 * Math.floor(k / 2) + (k % 2) * 0.5, z = k % 2 ? -8.9 : -7.4;
    stand(cam, out, G(k + 20), x, PLAT_Y, z, { expr: beer ? (k % 3 ? "grin" : "laugh") : "neutral", look: -1, hold: beer && k % 3 !== 2 ? "beer" : undefined }, [W(64) + 0.1 * k]);
  }
  stand(cam, out, CAP(), 76.2, PLAT_Y, -7.9, { expr: beer ? "smile_closed" : "stern", facing: 1, hold: beer ? "beer" : undefined }, [W(64)]);
};
const HALL_GUARDS: [number, number][] = [[1.0, -9.0], [5.0, -9.0], [-5.5, -9.2], [11.0, -9.2], [-10.0, -5.0]];
const guards = (cam: CamInfo, out: Stage) => HALL_GUARDS.forEach(([x, z], k) => stand(cam, out, G(k + 30), x, 0, z, { expr: "stern", look: k % 2 ? -1 : 1 }));
/** hall: guards on every door, the mayor led out under arrest */
const hall = (cam: CamInfo, t: number, out: Stage) => {
  guards(cam, out);
  const arrested = t >= W(77) - 0.1;
  if (arrested) {
    stand(cam, out, R(5, MAYOR, "mayor"), DOOR[0], 0, -7.6, { expr: "shock", up: 0.9, wave: 0.9 }, [W(78)]);
    stand(cam, out, G(41), DOOR[0] - 1.0, 0, -7.4, { expr: "stern", look: 1 });
    stand(cam, out, G(42), DOOR[0] + 1.0, 0, -7.4, { expr: "stern", look: -1 });
  }
  stand(cam, out, CAP(), 6.8, 0, -6.6, { expr: "stern", facing: -1, point: arrested ? q(smooth((t - W(78) + LEAD) / 0.3), 10) : undefined });
};
/** cash: the treasurer hands over the town's money, the captain signs for it */
const cash = (cam: CamInfo, t: number, out: Stage) => {
  const n = q(smooth((t - W(83)) / 1.6), 12), signed = q(clamp01((t - W(93) + 0.05) / 0.8), 12);
  out.fx.push({ key: `cash${n}`, cw: 800, ch: 520, draw: (p) => fxCash(p, n), x: TABLE[0] - 0.05, y: 0.975, z: TABLE[2] - 0.15, w: 0.92, h: 0.6, flat: true });
  out.fx.push({ key: `receipt${signed}`, cw: 600, ch: 430, draw: (p) => fxReceipt(p, signed), x: TABLE[0] + 0.28, y: 0.98, z: TABLE[2] + 0.22, w: 0.42, h: 0.3, flat: true, rot: 0.08 });
  stand(cam, out, R(6, CLERK, "clerk"), TABLE[0] + 0.1, 0, TABLE[2] - 0.95, { expr: "nervous", look: -1 });
  stand(cam, out, CAP(), TABLE[0] - 0.95, 0, TABLE[2] + 0.5, { expr: t >= W(86) ? "grin" : "stern", facing: 1, point: t >= W(83) - LEAD && t < W(91) ? 0.8 : undefined }, [W(86)]);
  burst(out, t, W(93) + 0.75, TABLE[0] + 0.45, 1.02, TABLE[2] + 0.2, 0.3, 4 / FPS);
};
/** order: everything perfectly in its place */
const order = (cam: CamInfo, t: number, out: Stage) => {
  guards(cam, out);
  stand(cam, out, CAP(), DOOR[0], 0, -8.0, { expr: "smile_closed" });
  [[-2, 6.6, 0], [1.5, 6.9, 2], [9, 6.6, 4], [12, 6.8, 1]].forEach(([x, z, v], k) => stand(cam, out, R(50 + k, FOLK[v], `f${v}`), x, 0, z, { expr: "shock", look: -1 }));
};
/** nopass: the directory board, and no passport office on it */
const nopass = (cam: CamInfo, t: number, out: Stage) => {
  out.fx.push({ key: "board", cw: 400, ch: 600, draw: fxBoard, x: BOARD[0], y: BOARD[1], z: BOARD[2], w: 0.8, h: 1.2, yaw: 0 });
  const huh = t >= W(110) - LEAD;
  stand(cam, out, CAP(), -0.3, 0, -8.7, { expr: huh ? "dazed" : "neutral", facing: -1, look: -1, headTilt: huh ? 6 : 0 }, [W(110)]);
  if (huh) { const k = pop(t, W(110) - LEAD); out.fx.push({ key: "question", cw: 400, ch: 400, draw: fxQuestion, x: -0.85, y: 2.15, z: -8.5, w: 0.42 * k, h: 0.42 * k }); }
};
/** vest: the hi-vis man with a clipboard strolls in; the porter even salutes */
const vest = (cam: CamInfo, t: number, out: Stage) => {
  const p = vestPos(t), p2 = vestPos(t + 0.05), mv = Math.hypot(p2[0] - p[0], p2[2] - p[2]) > 1e-4;
  const who = R(7, HIVIS, "hivis");
  if (mv) walker(cam, out, who, p[0], p[2], p2[0] - p[0], p2[2] - p[2], 1.4, "smile_closed", { hold: "clipboard" });
  else stand(cam, out, who, p[0], 0, p[2], { expr: "smile_closed", hold: "clipboard" });
  const near = Math.hypot(p[0] - DOOR[0], p[2] - DOOR[2]);
  stand(cam, out, R(8, PORTER, "porter"), DOOR[0] + 1.05, 0, DOOR[2] + 0.85, { expr: "smile", facing: -1, salute: near < 3 ? q(smooth((3 - near) / 0.8), 10) : undefined });
};
/** prussia: the captain strolls the sidewalk; people bow, the policeman and a soldier salute */
const prussia = (cam: CamInfo, t: number, out: Stage) => {
  const cx = prussiaX(t);
  walker(cam, out, CAP(), cx, 5.0, 1, 0, 1.1, "smile_closed");
  const near = (x: number) => smooth(1 - Math.abs(x - cx) / 3.2);
  [[22.5, 6.6, 1], [25.0, 6.8, 0], [27.6, 6.5, 3]].forEach(([x, z, v], k) =>
    stand(cam, out, R(60 + k, FOLK[v], `f${v}`), x, 0, z, { expr: "nervous", facing: -1, tilt: q(-16 * near(x), 4), headTilt: q(-8 * near(x), 4) }));
  stand(cam, out, R(64, POLICE, "police"), 26.4, 0, 3.4, { expr: "stern", facing: -1, salute: q(near(26.4), 10) });
  stand(cam, out, G(50), 30.5, 0, 6.3, { expr: "stern", facing: -1, salute: q(near(30.5), 10) });
};
/** station: the captain turns back into a shoemaker and vanishes */
const station = (cam: CamInfo, t: number, out: Stage) => {
  const tc = W(140) - LEAD, tv = W(143) - LEAD, x0 = 100.2, z = -8.2;
  if (t < tc) stand(cam, out, CAP(), x0, PLAT_Y, z, { expr: "smile_closed" });
  else if (t < tv) walker(cam, out, VO(), x0 + 0.8 * (t - tc), z, 1, 0, 0.8, "grin", { hold: "bag" }, PLAT_Y);
  puff(out, t, tc - 0.1, x0, PLAT_Y + 1.1, z + 0.1, 1.8);
  puff(out, t, tv - 0.1, x0 + 0.8 * (tv - tc), PLAT_Y + 1.1, z + 0.1, 1.9);
};
/** caught: ten days later; the policeman, and the old cellmate who wants the reward */
const caught = (cam: CamInfo, t: number, out: Stage) => {
  const grab = t >= W(150) - LEAD;
  stand(cam, out, VO(), -70.35, 0, -1.3, { expr: grab ? "shock" : "neutral", up: grab ? 0.8 : undefined }, [W(150)]);
  stand(cam, out, R(9, POLICE, "police"), -69.45, 0, -1.7, { expr: "stern", facing: -1, point: grab ? q(smooth((t - W(150) + LEAD) / 0.3), 10) : undefined });
  stand(cam, out, R(10, CELLMATE, "cellmate"), -71.25, 0, -0.6, { expr: "grin", facing: 1, point: t >= W(149) - LEAD && t < W(153) ? 1 : undefined, wave: t >= W(153) ? 0.3 : undefined }, [W(149)]);
};
/** prison: four years behind bars */
const prison = (cam: CamInfo, t: number, out: Stage) => {
  stand(cam, out, VO(), PRISON[0], 0, PRISON[2] + 0.45, { expr: "nervous", look: -1 }, [], 1, false);
  out.fx.push({ key: "bars", cw: 600, ch: 520, draw: fxBars, x: PRISON[0], y: 1.45, z: PRISON[2] + 0.95, w: 2.1, h: 1.82, yaw: 0 });
};
/** laugh: the whole square laughing, and the Kaiser, who signs the pardon */
const laugh = (cam: CamInfo, t: number, out: Stage) => {
  const spots: [number, number][] = [[-1.5, -2.0], [1.0, -3.6], [3.4, -1.4], [5.8, -3.0], [-3.6, 0.6], [7.8, 0.2], [0.2, 1.8], [10.2, -2.4]];
  spots.forEach(([x, z], k) => {
    const bounce = q(4 * Math.sin(t * 9 + k * 1.7), 4);
    stand(cam, out, k === 6 ? G(60) : R(70 + k, FOLK[k % 6], `f${k % 6}`), x, 0, z, { expr: k % 3 ? "laugh" : "grin", tilt: bounce, look: k % 2 ? 1 : -1 });
  });
  const pardon = t >= W(168) - LEAD;
  stand(cam, out, R(11, KAISER_O, "kaiser"), KAISER[0], 0, KAISER[2], { expr: pardon ? "smile_closed" : "laugh", tilt: pardon ? 0 : q(3 * Math.sin(t * 10), 4), hold: pardon ? "scroll" : undefined }, [W(168)]);
};
/** wax: Voigt beside his own wax figure, signing photos for fans */
const wax = (cam: CamInfo, t: number, out: Stage) => {
  out.places.push(person(cam, CAP(12), WAX[0], 0.4, WAX[2], { side: false, mirror: false }, { mode: "stand", expr: "stern", blink: 0, light: undefined }, {}));
  const sign = t >= W(178) - LEAD;
  stand(cam, out, VO(), WAX[0] + 0.85, 0, WAX[2] - 0.45, { expr: "grin", facing: 1, hold: sign ? "photo" : undefined }, [W(178)]);
  stand(cam, out, R(80, FOLK[1], "f1"), WAX[0] + 1.7, 0, WAX[2] - 1.6, { expr: "smile", facing: -1, hold: t >= W(180) ? "photo" : undefined });
  stand(cam, out, R(81, FOLK[4], "f4"), WAX[0] + 2.3, 0, WAX[2] - 0.9, { expr: "laugh", facing: -1 });
};
/** lux: Luxembourg, the passport at last */
const lux = (cam: CamInfo, t: number, out: Stage) => {
  const got = t >= W(190) - LEAD;
  stand(cam, out, VO(), LUX[0], 0, LUX[2], { expr: got ? "grin" : "smile_closed", hold: got ? "passport" : undefined }, [W(190)]);
  walker(cam, out, R(90, FOLK[3], "f3"), LUX[0] - 6 + 0.8 * (t - t0Of("lux")), 2.6, 1, 0, 0.8, "smile");
};

/** everything with a face in shot `id` at time t */
export const stage = (id: number, t: number, cam: CamInfo): Stage => {
  const out: Stage = { places: [], fx: [] };
  const s = SHOTS[id - 1];
  LNAME = s.light; T0 = t;
  findSun(cam, SUN);
  const fn: Record<string, (c: CamInfo, t: number, o: Stage) => void> = { hook, voigt, junk, squad, train, hall, cash, order, nopass, vest, prussia, station, caught, prison, laugh, wax, lux };
  fn[s.set]?.(cam, t, out);
  return out;
};
export { FPS };
