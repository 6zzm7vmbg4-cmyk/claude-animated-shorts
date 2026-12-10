// Our cast as lit flat sprites in the 3D world. Each frame every character asks for a drawing (a key + a draw call);
// the pool keeps one canvas per distinct drawing, so soldiers marching in step share canvases (7 head shapes x 4
// outfits). Characters are yaw-only billboards shaded by cardShade() (scene tint, bright floor, side gradient toward
// the sun, painted crescent in the drawing); standing ones get a soft multiply contact blob. Effects are unlit cards.
// Cards, effects and blobs live on the NOINK layer so the world ink pass never outlines their quads.
import * as THREE from "three";
import {
  Pen, bodyFront, bodySide, fxBurst, fxCreak, fxShadow, fxContact, Outfit, Expr, FrontOpts, SideOpts,
  SCHAB, KRENZ, official, journo, guard, JAEGER, folk1989, fxMemo, fxTV, fxPassport, fxPapers, fxRingLines,
} from "./toon";
import {
  FPS, SHOTS, SID, V3, W, PR, TABLE_Z, SEAT_Z, CORR, LR, TVSET, TVCAM, BAR_Z, BOOTH, T_OPEN, flowAt, smooth, clamp01,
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
const FOLK = Array.from({ length: 18 }, (_, v) => folk1989(v));
const PRESS = Array.from({ length: 14 }, (_, v) => journo(v));
const OFF = [0, 1, 2].map((v) => official(v));
const GUARD = [0, 1, 2].map((v) => guard(v));
/** head-shape seed: 7 shapes, so marching soldiers in step still share canvases */
const seedOf = (i: number) => ((i * 5 + 3) % 7) + 1;
/** drawing resolution by distance: [canvas w, h, scale from the 600 x 1000 design]; sized for the 1440 x 2560 final */
const tier = (d: number): [number, number, number] =>
  d < 3.2 ? [1800, 3000, 3.0] : d < 6.5 ? [1080, 1800, 1.8] : d < 16 ? [480, 800, 0.8] : [240, 400, 0.4];

// ---------------- light ----------------
const SUN = new THREE.Vector3(0.5, 0.75, -0.4).normalize();
const tmp = new THREE.Vector3();
let LNAME: "day" | "golden" | "night" = "day";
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
const CONTACT: Record<"day" | "golden" | "night", [number, number, number]> = { day: [0.2, 0.21, 0.33], golden: [0.24, 0.2, 0.33], night: [0.16, 0.17, 0.3] };
const TAIL: [number, number, number] = [0.42, 0.44, 0.62];
const toSrgb = (v: number) => { const c = clamp01(v); return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055; };
const hexOf = (c: [number, number, number], k: number) => "#" + c.map((v) => Math.round(255 * toSrgb(1 - (1 - v) * k)).toString(16).padStart(2, "0")).join("");
const blob = (out: Stage, x: number, y: number, z: number, sc = 1, k = 1) => {
  const hl = Math.hypot(SUN.x, SUN.z) || 1, ox = -SUN.x / hl, oz = -SUN.z / hl, rot = Math.atan2(-ox, -oz);
  if (LNAME !== "golden") {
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
  const view = viewOf(cam, x, z, dx, dz), ph = q(((T0 * v) / 1.6 + hh(who.i, 5)) % 1, 16);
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
const px = PR[0];
/** someone seated on a chair (press room, sofa): drawn in sit mode, card lifted to the seat */
const sit = (cam: CamInfo, out: Stage, who: Role, x: number, z: number, fo: FrontOpts, seat = 0.34, swaps: number[] = []) => {
  const blink = lidAt(T0, who.i, swaps);
  const up = fo.mode === "stand"; // someone who stood up from their chair
  out.places.push(person(cam, who, x, up ? 0 : seat, z - (up ? 0.25 : 0), { side: false, mirror: !!fo.facing && fo.facing < 0 }, { mode: "sit", blink, ...fo }, {}));
};
/** the podium: Schabowski in the middle, two officials */
const podium = (cam: CamInfo, t: number, out: Stage, schab: FrontOpts, swaps: number[] = []) => {
  sit(cam, out, R(1, SCHAB, "schab"), px, SEAT_Z, schab, 0.5, swaps);
  sit(cam, out, R(2, OFF[0], "off0"), px - 2.1, SEAT_Z, { expr: "neutral", facing: 1, look: 1 }, 0.5);
  sit(cam, out, R(3, OFF[1], "off1"), px + 2.1, SEAT_Z, { expr: "neutral", facing: -1, look: -1 }, 0.5);
};
const ROWS = [0.6, 2.0, 3.4, 4.8];
/** the reporters in their rows (seat at z + 0.2), skipping any slot in `skip` */
const reporters = (cam: CamInfo, t: number, out: Stage, special: Record<string, FrontOpts> = {}) => {
  let k = 0;
  ROWS.forEach((z, ri) => {
    for (let ci = 0; ci < 9; ci++) {
      const key = `${ri},${ci}`, x = px - 5.2 + ci * 1.3;
      k++;
      if (hh(k, 40) < 0.22 && !special[key]) continue; // empty chairs
      const fo: FrontOpts = special[key] ?? { expr: (["neutral", "dazed", "neutral", "stern", "yawn", "neutral"] as Expr[])[Math.floor(hh(k, 41) * 6)], facing: x > px ? -1 : 1 };
      sit(cam, out, R(200 + k, PRESS[k % 14], `p${k % 14}`), x, z + 0.2, fo);
    }
  });
};
const memo = (cam: CamInfo, t: number, out: Stage) => {
  out.fx.push({ key: "memo", cw: 620, ch: 800, draw: fxMemo, x: px + 0.95, y: 0.785, z: TABLE_Z - 0.02, w: 0.42, h: 0.56, flat: true, rot: 0.12 });
  podium(cam, t, out, { expr: "neutral", look: 0 });
};
const press = (cam: CamInfo, t: number, out: Stage, extra: Record<string, FrontOpts> = {}) => {
  podium(cam, t, out, { expr: "neutral", prop: ["paper", 0.55], facing: 0 });
  reporters(cam, t, out, extra);
  // the TV camera operator
  stand(cam, out, R(300, PRESS[5], "p5"), TVCAM[0] - 0.55, 0, TVCAM[2] + 0.45, { expr: "neutral", facing: -1 });
};
const yawnScene = (cam: CamInfo, t: number, out: Stage) => {
  const yawning = (t - W(44)) % 2.6 < 1.6;
  press(cam, t, out, { "1,2": { expr: yawning ? "yawn" : "dazed", up: yawning ? 0.6 : undefined, facing: 1 }, "1,3": { expr: "dazed", facing: 1 } });
};
/** the corridor: Krenz hands Schabowski the paper on "note" */
const handoff = (cam: CamInfo, t: number, out: Stage) => {
  const given = t >= W(54) - LEAD, x0 = CORR[0];
  stand(cam, out, R(10, KRENZ, "krenz"), x0 - 0.45, 0, -0.6, { expr: given ? "smile" : "neutral", facing: 1, ...(given ? {} : { prop: ["paper", 0.35] }) }, [W(54)]);
  stand(cam, out, R(1, SCHAB, "schab"), x0 + 0.35, 0, 0.2, { expr: t >= W(59) - LEAD ? "neutral" : "smile", facing: -1, look: t >= W(59) - LEAD ? 0.6 : -1, ...(given ? { prop: ["paper", 0.55] } : {}) }, [W(54), W(59)]);
};
const readScene = (cam: CamInfo, t: number, out: Stage) => {
  podium(cam, t, out, { expr: t > W(76) ? "stern" : "neutral", prop: ["paper", 0.5], look: 0.3 }, [W(76)]);
  reporters(cam, t, out);
};
const ask = (cam: CamInfo, t: number, out: Stage) => {
  const up = t >= W(84) - LEAD;
  press(cam, t, out, { "0,5": { expr: "stern", up: up ? 1 : undefined, facing: -1, mode: up ? "stand" : "sit" }, "0,4": { expr: "nervous", facing: 1, look: 1 }, "0,6": { expr: "neutral", facing: -1, look: -1 } });
};
const shuffle = (cam: CamInfo, t: number, out: Stage) => {
  const settled = t >= W(93) - LEAD, sure = t >= W(98) - LEAD;
  podium(cam, t, out, { expr: sure ? "smile" : settled ? "neutral" : "nervous", look: settled ? 0 : 0.6, ...(settled ? { prop: ["paper", 0.5] } : {}) }, [W(93), W(98)]);
  if (!settled) {
    const u = q((t * 1.4) % 1, 16);
    out.fx.push({ key: `papers${u}`, cw: 600, ch: 600, draw: (p) => fxPapers(p, u), x: px + 0.05, y: 0.98, z: SEAT_Z + 0.75, w: 0.62, h: 0.62 });
  }
  reporters(cam, t, out);
};
const live = (cam: CamInfo, t: number, out: Stage) => press(cam, t, out);
const guardsScene = (cam: CamInfo, t: number, out: Stage) => {
  stand(cam, out, R(40, GUARD[0], "g0"), 6.6, 0, 46.9, { expr: "neutral", facing: -1, look: -1 });
  stand(cam, out, R(41, GUARD[1], "g1"), 4.6, 0, 44.9, { expr: t > W(111) ? "whistle" : "neutral", facing: 1 });
};
const westtv = (cam: CamInfo, t: number, out: Stage) => {
  const happy = t >= W(125) - LEAD;
  out.fx.push({ key: `tv${q(t % 1, 8)}`, cw: 800, ch: 600, draw: (p) => fxTV(p, q(t % 1, 8)), x: TVSET[0], y: TVSET[1], z: TVSET[2], w: 0.95, h: 0.71 });
  sit(cam, out, R(50, FOLK[4], "f4"), LR[0] - 1.0, LR[2] + 1.25, { expr: happy ? "shock" : "neutral", look: -1, up: happy ? 0.8 : undefined }, 0.3, [W(125)]);
  sit(cam, out, R(51, FOLK[5], "f5"), LR[0] + 0.15, LR[2] + 1.25, { expr: happy ? "cheer" : "neutral", look: -1, wave: happy ? 0.9 : undefined }, 0.3, [W(125)]);
};
const didnt = (cam: CamInfo, t: number, out: Stage) => {
  stand(cam, out, R(42, GUARD[2], "g2"), -1.5, 0, BAR_Z - 0.9, { expr: "stern", facing: 1 });
  stand(cam, out, R(43, GUARD[0], "g0"), 1.9, 0, BAR_Z - 1.1, { expr: "stern", facing: -1 });
};
/** people heading down Bornholmer Strasse to the checkpoint (walking toward -z) */
const check = (cam: CamInfo, t: number, out: Stage) => {
  for (let k = 0; k < 26; k++) {
    const x = (hh(k, 1) - 0.5) * 9, v = 1.2 + 0.5 * hh(k, 2), z = 70 + 22 * hh(k, 3) - v * (t - W(129));
    walker(cam, out, R(60 + k, FOLK[k % 18], `f${k % 18}`), x, z, 0, -1, v, (["smile", "neutral", "nervous", "smile_closed"] as Expr[])[k % 4]);
  }
};
/** the packed crowd in front of the barrier; after the opening (flow > 0) they stream through toward -z */
const crowd = (cam: CamInfo, t: number, out: Stage, chant: boolean, flow = -1) => {
  for (let k = 0; k < 70; k++) {
    const row = Math.floor(k / 10), col = k % 10;
    const x = -6.4 + col * 1.2 + (hh(k, 1) - 0.5) * 0.7 + (row % 2) * 0.5, z0 = BAR_Z + 1.4 + row * 1.25 + hh(k, 2) * 0.5;
    const who = R(400 + k, FOLK[k % 18], `f${k % 18}`);
    const start = 0.25 * row + 0.6 * hh(k, 3);
    if (flow > start) {
      const v = 1.5 + 0.5 * hh(k, 4), z = z0 - v * (flow - start);
      walker(cam, out, who, x, z, 0, -1, v, k % 3 ? "cheer" : "relief", k % 4 === 0 ? { up: 1 } : {});
    } else {
      const beat = Math.sin((t * 2.2 + hh(k, 5) * 0.4) * Math.PI * 2);
      const fo: FrontOpts = chant
        ? { expr: k % 3 === 0 ? "laugh" : k % 3 === 1 ? "shock" : "stern", ...(k % 2 ? { up: q(0.35 + 0.65 * Math.max(0, beat), 6) } : {}) }
        : { expr: (["nervous", "neutral", "stern", "smile"] as Expr[])[k % 4] };
      stand(cam, out, who, x, 0, z0, fo);
    }
  }
};
/** hook / end: the crowd streams across, a steady river of people (flow = seconds since the gate opened) */
const stream = (cam: CamInfo, t: number, out: Stage, flow: number, z0: number, z1: number, n: number) => {
  for (let k = 0; k < n; k++) {
    const v = 1.4 + 0.6 * hh(k, 4), span = z0 - z1, x = (hh(k, 1) - 0.5) * 14.5;
    const z = z0 - ((flow * v + hh(k, 2) * span) % span);
    const fx = k % 5 === 0 ? { up: 1 } : k % 7 === 0 ? { wave: 0.8 } : {};
    walker(cam, out, R(500 + k, FOLK[k % 18], `f${k % 18}`), x, z, 0, -1, v, (["cheer", "relief", "laugh", "shock", "relief_open"] as Expr[])[k % 5], fx);
  }
};
/** West Berliners waiting at the west end of the bridge, cheering */
const welcome = (cam: CamInfo, t: number, out: Stage) => {
  for (let k = 0; k < 22; k++) {
    const sx = k % 2 ? 1 : -1, x = sx * (BRIDGE_HW_C + 0.8 + 2.6 * hh(k, 1)), z = -30 - 16 * hh(k, 2);
    stand(cam, out, R(600 + k, FOLK[(k + 5) % 18], `f${(k + 5) % 18}`), x, 0, z, { expr: k % 2 ? "cheer" : "laugh", wave: q(0.5 + 0.5 * Math.sin(t * 6 + k), 6) });
  }
};
const BRIDGE_HW_C = 8;
const jaeger = (cam: CamInfo, t: number, out: Stage) => {
  crowd(cam, t, out, true);
  stand(cam, out, R(44, JAEGER, "jaeger"), 7.6, 0, 46.8, { expr: t >= W(151) - LEAD ? "pained" : "nervous", prop: ["phone", 0.05], facing: -1 }, [W(151)]);
  const u = q((t * 2) % 1, 10);
  if ((t * 1.1) % 1 < 0.55) out.fx.push({ key: `ring${u}`, cw: 600, ch: 600, draw: (p) => fxRingLines(p, u), x: 7.3, y: 2.35, z: 46.7, w: 0.8, h: 0.8 });
};
const stampScene = (cam: CamInfo, t: number, out: Stage) => {
  const ts = W(162) - LEAD, n = (t - ts) * FPS;
  const k = n < -9 ? 0.2 : n < 0 ? 0.2 * (1 - smooth((n + 9) / 9)) : n < 6 ? 1 : 1 - 0.8 * smooth((n - 6) / 8);
  crowd(cam, t, out, false);
  stand(cam, out, R(45, GUARD[1], "g1"), 6.75, 0, 49.5, { expr: "stern", prop: ["stamp", q(k, 20)], facing: -1 });
  stand(cam, out, R(46, FOLK[7], "f7"), 5.75, 0, 48.3, { expr: "smile", prop: ["passport", 0.4], facing: 1 });
  // the first few let through, walking off toward the bridge
  for (let j = 0; j < 3; j++) walker(cam, out, R(47 + j, FOLK[(j * 5 + 2) % 18], `f${(j * 5 + 2) % 18}`), -1.5 + j * 1.6, 41 - 1.3 * (t - W(154)) - j * 2.5, 0, -1, 1.3, "smile");
  out.fx.push({ key: `pass${t >= ts ? 1 : 0}`, cw: 800, ch: 570, draw: (p) => fxPassport(p, t >= ts ? 1 : 0), x: 7.12, y: 1.035, z: BOOTH[2], w: 0.42, h: 0.3, flat: true, rot: Math.PI / 2 + 0.1 });
  burst(out, t, ts, 7.0, 1.12, BOOTH[2] - 0.12, 0.16, 3 / FPS);
};
const openScene = (cam: CamInfo, t: number, out: Stage, id: number) => {
  const flow = flowAt(id, t);
  crowd(cam, t, out, t < T_OPEN, flow);
  stand(cam, out, R(44, JAEGER, "jaeger"), 7.2, 0, 46.2, { expr: t >= T_OPEN ? "relief" : "pained", facing: -1 }, [T_OPEN]);
  stand(cam, out, R(43, GUARD[0], "g0"), -7.6, 0, 43.4, { expr: t >= T_OPEN ? "shock" : "stern", facing: 1 }, [T_OPEN]);
};

/** everything with a face in shot `id` at time t */
export const stage = (id: number, t: number, cam: CamInfo): Stage => {
  const out: Stage = { places: [], fx: [] };
  const s = SHOTS[id - 1];
  LNAME = s.light; T0 = t;
  findSun(cam, SUN);
  switch (s.set) {
    case "hook": stream(cam, t, out, flowAt(id, t), 62, 16, 46); break;
    case "memo": memo(cam, t, out); break;
    case "press": press(cam, t, out); break;
    case "yawn": yawnScene(cam, t, out); break;
    case "handoff": handoff(cam, t, out); break;
    case "read": readScene(cam, t, out); break;
    case "ask": ask(cam, t, out); break;
    case "shuffle": shuffle(cam, t, out); break;
    case "live": live(cam, t, out); break;
    case "guards": guardsScene(cam, t, out); break;
    case "westtv": westtv(cam, t, out); break;
    case "didnt": didnt(cam, t, out); break;
    case "check": check(cam, t, out); break;
    case "crowd": crowd(cam, t, out, true); break;
    case "jaeger": jaeger(cam, t, out); break;
    case "stamp": stampScene(cam, t, out); break;
    case "open": openScene(cam, t, out, id); break;
    case "end": stream(cam, t, out, flowAt(id, t), 60, -44, 120); welcome(cam, t, out); break;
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
