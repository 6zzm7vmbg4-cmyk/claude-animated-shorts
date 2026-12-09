// Timeline of the Hamburg short ("The Night the Sea Came to Hamburg", 16-17 February 1962): every shot, camera key,
// kick and reaction is tied to a WORD of the voice-over (words.json, [{w, s, e}] in seconds), so a new voice only means
// a new words.json. The world: the Elbe (river, -z) behind a grass dike that runs along x, the Wilhelmsburg garden
// colony (huts) on the low land behind it (+z), the city's operations room far off at x ~ 400 (sand table of the
// estuary, Schmidt's desk under the wall map). Story physics: the river level per shot, the dike breaks at TBR (just
// before "break"); the land flood is a radial front from the breach plus a settled level that rises over the night.
// Camera grammar as in the bridge short: smootherstep glides, creeping push-ins, hard cuts on big reframes, 7-frame
// flip kicks on impacts.
import WORDS from "./words.json";

export const FPS = 30;
export type V3 = [number, number, number];
export const D0 = 0; // land level

type Word = { w: string; s: number; e: number };
const WD = WORDS as Word[];
/** onset of word i in seconds, and its frame */
export const W = (i: number) => WD[Math.max(0, Math.min(i, WD.length - 1))].s;
export const WE = (i: number) => WD[Math.max(0, Math.min(i, WD.length - 1))].e;
export const WF = (i: number) => Math.round(W(i) * FPS);
export const VOICE_END = WD[WD.length - 1].e;
export const TOTAL = Math.round((VOICE_END + 2.2) * FPS);

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
export const easeOut = (u: number) => 1 - (1 - clamp01(u)) ** 4;

// ---------------- the place ----------------
/** dike profile across z: river toe (y = -1.5) at z = -16, crest z in [-8, -5.5] at y = DIKE_H, land toe z = 0 */
export const DIKE_H = 5.0, CREST_Z0 = -8, CREST_Z1 = -5.5, RIVER_TOE = -16, LAND_TOE = 0;
/** dike surface height at z (1962 profile); `raise` lifts the crest (1976: rebuilt higher) */
export const dikeY = (z: number, raise = 1) => {
  const H = DIKE_H * raise;
  if (z <= RIVER_TOE) return -1.5;
  if (z < CREST_Z0) return -1.5 + (H + 1.5) * smooth((z - RIVER_TOE) / (CREST_Z0 - RIVER_TOE)) ;
  if (z <= CREST_Z1) return H;
  if (z < LAND_TOE) return H * (1 - smooth((z - CREST_Z1) / (LAND_TOE - CREST_Z1)));
  return 0;
};
/** the breaches (x centres); the first is the hero breach the camera sees close */
export const BREACHES = [0, -74, 68, -150, 142];
export const BREACH_W = 12;
/** the hero family's hut (front door faces +z, the dike behind it) */
export const HUT0: V3 = [8, 0, 13];
export const HUT_W = 4.2, HUT_D = 3.4, HUT_EAVE = 2.3, HUT_RIDGE = 3.35;
/** operations room (police HQ) far from the colony: sand table and Schmidt's desk */
export const ROOM: V3 = [400, 0, 0];
export const TABLE_C: V3 = [400, 0.95, 0.6]; // sand table top centre
export const DESK: V3 = [402.6, 0, -2.4]; // Schmidt stands behind it, facing +z
export const MAP_C: V3 = [402.6, 2.15, -3.9]; // wall map centre on the back wall

// ---------------- water ----------------
/** seconds after the hero breach (story time) */
export type Light = "day" | "golden" | "night";
export type Scene = "hook" | "est" | "funnel" | "huts" | "night" | "spill" | "break" | "morning" | "schmidt" | "lucky" | "unlucky"
  | "calls" | "heli" | "angels" | "memorial" | "law" | "end";
export type ShotDef = {
  id: number; a: number; b: number; light: Light; set: Scene; tau: (t: number) => number;
  river: number; raise: number; rain: number; lights: boolean;
};
const cutAt = (i: number) => WF(i) - 3;
const CUTS: [Scene, number][] = [
  ["hook", 0], ["est", 13], ["funnel", 28], ["huts", 51], ["night", 64], ["spill", 72], ["break", 80], ["morning", 88],
  ["schmidt", 104], ["lucky", 111], ["unlucky", 116], ["calls", 126], ["heli", 140], ["angels", 151], ["memorial", 156], ["law", 170], ["end", 179],
];
export const TBR = W(83) - 0.05; // the hero breach opens just before "break"
const real = (t: number) => t;
const TAU: Partial<Record<Scene, (t: number) => number>> = {
  hook: (t) => TBR + 5 * 3600 + t, // flash-forward: before dawn, the colony under water
  morning: (t) => TBR + 7 * 3600 + t, heli: (t) => TBR + 9 * 3600 + t, angels: (t) => TBR + 9 * 3600 + t,
  memorial: (t) => TBR + 20 * 3600 + t,
};
/** river level per scene (land = 0, crest = 5.0 m; 1976 crest 6.4 m) */
const META: Record<Scene, { light: Light; river: number; raise?: number; rain?: number; lights?: boolean }> = {
  hook: { light: "night", river: 4.4, rain: 1 },
  est: { light: "golden", river: 3.7, rain: 0.5 },
  funnel: { light: "day", river: 0 },
  huts: { light: "golden", river: 4.0, rain: 0.4 },
  night: { light: "night", river: 4.6, rain: 1, lights: true },
  spill: { light: "night", river: 5.3, rain: 1 },
  break: { light: "night", river: 5.35, rain: 1 },
  morning: { light: "day", river: 4.2 },
  schmidt: { light: "day", river: 0 }, lucky: { light: "day", river: 0 }, unlucky: { light: "day", river: 0 }, calls: { light: "day", river: 0 },
  heli: { light: "day", river: 3.8 }, angels: { light: "day", river: 3.8 },
  memorial: { light: "golden", river: 2.6 },
  law: { light: "day", river: 1.6 },
  end: { light: "golden", river: 5.6, raise: 1.28, rain: 0.35 },
};
export const SHOTS: ShotDef[] = CUTS.map(([set, wi], k) => ({
  id: k + 1, a: k === 0 ? 0 : cutAt(wi), b: k + 1 < CUTS.length ? cutAt(CUTS[k + 1][1]) : TOTAL,
  tau: TAU[set] ?? real, set, light: META[set].light, river: META[set].river, raise: META[set].raise ?? 1,
  rain: META[set].rain ?? 0, lights: !!META[set].lights,
}));
export const SID: Record<Scene, number> = Object.fromEntries(SHOTS.map((s) => [s.set, s.id])) as Record<Scene, number>;
/** crossfades (frames) at place/time changes */
export const XFADE: Record<number, number> = {
  [SID.funnel]: 8, [SID.huts]: 8, [SID.night]: 12, [SID.morning]: 12, [SID.schmidt]: 10, [SID.heli]: 10, [SID.memorial]: 14, [SID.law]: 12, [SID.end]: 12,
};
export const FLASH_AT = SHOTS[1].a;

export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];
export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (const s of SHOTS) {
    const x = XFADE[s.id];
    if (x && f >= s.a - x / 2 && f < s.a + x / 2) return [{ id: s.id - 1, alpha: 1 }, { id: s.id, alpha: (f - (s.a - x / 2) + 1) / (x + 1) }];
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};
/** story seconds after the hero breach for shot id at film time t (negative = before) */
export const sAt = (id: number, t: number) => SHOTS[id - 1].tau(t) - TBR;

/** river level for shot id at time t: the spill shot rises past the crest while we watch */
export const riverAt = (id: number, t: number) => {
  const s = SHOTS[id - 1];
  if (s.set === "spill") return 4.75 + 0.6 * smooth((t - W(74)) / 1.6);
  return s.river;
};
/** how far breach i has opened (0 intact .. 1 cut to the land) at story time sB */
export const breachK = (i: number, sB: number) => {
  const t0 = i === 0 ? 0 : i === 1 ? 0.55 : i === 2 ? 0.8 : 1.1 + 0.3 * (i - 3);
  return sB < t0 ? 0 : Math.min(1, 0.25 + 0.75 * smooth((sB - t0) / 0.9));
};
/** settled land flood level behind the dike (m): rises over the night, ~2.5 m by dawn (huts drowned to the eaves) */
export const landLevel = (sB: number) => (sB <= 0 ? 0 : 0.35 + 1.8 * smooth(sB / 7000) + 0.45 * smooth(sB / 8));
/** the front from the hero breach (centre [0, 0, 0]) */
export const Rfront = (sB: number) => (sB <= 0 ? 0 : 3 + 60 * (1 - Math.exp(-sB / 3.5)));
export const Hfront = (sB: number) => (sB <= 0 ? 0 : 0.25 + 1.4 * Math.exp(-sB / 3));
/** land water surface height at (x, z) (0 = dry); spill: a thin sheet at the dike toe from the overtopping */
export const landH = (id: number, x: number, z: number, t: number) => {
  const s = SHOTS[id - 1], sB = sAt(id, t);
  if (s.set === "spill") return Math.max(0, 0.22 * smooth((t - W(76)) / 1.2) * Math.exp(-((Math.max(0, z) / 9) ** 2)));
  if (!(s.set === "hook" || s.set === "break" || s.set === "morning" || s.set === "heli" || s.set === "angels" || s.set === "memorial")) return 0;
  if (sB <= 0) return 0;
  if (sB > 3600) return landLevel(sB);
  let h = 0;
  BREACHES.forEach((bx, i) => {
    const k = breachK(i, sB);
    if (k <= 0) return;
    const ss = sB - (i === 0 ? 0 : 0.6 + 0.3 * i), r = Math.hypot(x - bx, Math.max(0, z)), R = Rfront(Math.max(0, ss)), H = Hfront(Math.max(0, ss));
    const behind = r < R ? 0.5 + 0.7 * Math.exp(-r / 25) : 0;
    const crest = H * Math.exp(-(((r - R) / 3.2) ** 2));
    h = Math.max(h, behind + crest);
  });
  return h;
};

// ---------------- camera ----------------
export type Cam = { pos: V3; look: V3; fov: number; roll: number };
type Shot = Partial<Cam> & { pos: V3; look: V3 };
type Key = { f: number; dur?: number; cut?: boolean; s: (f: number) => Shot };
export const glide = (u: number) => { const x = clamp01(u); return x * x * x * (x * (6 * x - 15) + 10); };
const mix = (a: Cam, b: Cam, k: number): Cam => ({
  pos: a.pos.map((v, i) => v + (b.pos[i] - v) * k) as V3, look: a.look.map((v, i) => v + (b.look[i] - v) * k) as V3,
  fov: a.fov + (b.fov - a.fov) * k, roll: a.roll + (b.roll - a.roll) * k,
});
const full = (c: Shot): Cam => ({ fov: 40, roll: 0, ...c });
const run = (keys: Key[], f: number) => {
  let cur = full(keys[0].s(f));
  for (let i = 1; i < keys.length; i++) {
    const k = keys[i];
    if (f < k.f) break;
    cur = k.cut ? full(k.s(f)) : mix(cur, full(k.s(f)), glide((f - k.f) / (k.dur ?? 24)));
  }
  return cur;
};
const T = (f: number) => f / FPS;
const pushK = (f: number, f0: number, rate: number, punch = 0, n = 35) => {
  const x = Math.max(0, f - f0);
  let s = rate * x;
  if (punch > rate) for (let i = 0; i < Math.min(x, n); i++) s += (punch - rate) * Math.max(0, Math.min(1, (i + 0.5) / 8, (n - i - 0.5) / 8));
  return Math.exp(-s);
};
const dolly = (pos: V3, look: V3, k: number, rest: Partial<Cam> = {}): Shot =>
  ({ pos: [look[0] + (pos[0] - look[0]) * k, look[1] + (pos[1] - look[1]) * k, look[2] + (pos[2] - look[2]) * k], look, ...rest });
const zoom = (pos: V3, look: V3, fov: number, k: number, rest: Partial<Cam> = {}): Shot =>
  ({ pos, look, fov: (360 / Math.PI) * Math.atan(Math.tan((fov * Math.PI) / 360) * k), ...rest });

const F = WF;
const A = (s: Scene) => SHOTS[SID[s] - 1].a;
const H0 = HUT0;
// 1 hook (night, flash-forward): low over the flood water, the family on their hut roof, more roofs to the dike
const Ka = (f: number) => dolly([H0[0] + 9, 3.3, H0[2] + 16], [H0[0] - 1, 3.2, H0[2] - 2], pushK(f, 0, 0.0028, 0.006, 30), { fov: 44, roll: -0.03 });
// 2 est (dusk): the colony from the land side, the dike and the high river behind; then on the crest looking upstream
const Ea = (f: number) => zoom([30, 14, 62], [-2, 3.5, -6], 44, pushK(f, A("est"), 0.0018));
const Eb = (f: number) => dolly([-14, DIKE_H + 1.7, -4.8], [12, DIKE_H + 0.4, -22], pushK(f, F(18) - 3, 0.0024, 0.006, 30), { fov: 48, roll: 0.035 });
// 3 funnel: above the sand table, sea end at -x, city end at +x; closer on the narrow end on "narrow"
const TC = TABLE_C;
const Fa = (f: number) => dolly([TC[0] - 0.4, TC[1] + 3.1, TC[2] + 3.0], [TC[0] + 0.1, TC[1], TC[2] - 0.1], pushK(f, A("funnel"), 0.0022), { fov: 42 });
const Fb = (f: number) => dolly([TC[0] + 2.6, TC[1] + 1.15, TC[2] + 1.35], [TC[0] + 1.55, TC[1] + 0.05, TC[2]], pushK(f, F(38) - 3, 0.0022, 0.006, 30), { fov: 40, roll: -0.035 });
// 4 huts (dusk): the hero hut in its garden, the dike looming behind it
const Ha = (f: number) => dolly([H0[0] + 5.5, 1.6, H0[2] + 10.5], [H0[0] - 0.5, 2.6, H0[2] - 4], pushK(f, A("huts"), 0.0022), { fov: 46 });
const Hb = (f: number) => dolly([H0[0] - 2, 1.3, H0[2] + 7.0], [H0[0] - 3.5, 3.6, -9], pushK(f, F(60) - 3, 0.002, 0.006, 26), { fov: 52, roll: 0.03 });
// 5 night: the hut with its lit window; the push-in as the light goes out
const Na = (f: number) => dolly([H0[0] + 3.4, 1.7, H0[2] + 9.0], [H0[0] + 0.4, 1.6, H0[2] + 1.0], pushK(f, A("night"), 0.0028), { fov: 42 });
// 6 spill: at the dike toe looking up at the crest; the water sheets over it
const Sa = (f: number) => dolly([7, 1.4, 9], [-1, 5.2, -6.5], pushK(f, A("spill"), 0.0024, 0.005, 30), { fov: 50, roll: -0.03 });
// 7 break: wide on the hero breach from the colony; then a high wide along the dike: breaches down the line
const Ba = (f: number) => dolly([16, 6.5, 30], [-1, 2.2, -5], pushK(f, A("break"), 0.002, 0.006, 30), { fov: 46 });
const Bb = (f: number) => zoom([60, 46, 70], [-12, 0, -10], 50, pushK(f, F(85) - 3, 0.0018));
// 8 morning: aerial over the drowned colony; then the family on their roof in the cold
const Ma = (f: number) => zoom([-38, 30, 74], [6, 0, 18], 46, pushK(f, A("morning"), 0.0018));
const Mb = (f: number) => dolly([H0[0] + 5.2, 4.0, H0[2] + 7.0], [H0[0] - 0.2, 3.9, H0[2] - 0.4], pushK(f, F(98) - 3, 0.0024, 0.005, 30), { fov: 40, roll: 0.03 });
// 9-12 the operations room: Schmidt behind his desk under the wall map
const D = DESK;
const Ra = (f: number) => dolly([D[0] - 1.2, 1.75, D[2] + 5.6], [D[0] - 0.1, 1.75, D[2] - 0.6], pushK(f, A("schmidt"), 0.0022, 0.005, 30), { fov: 42 });
const Rb = (f: number) => dolly([D[0] + 1.3, 1.65, D[2] + 3.2], [D[0] + 0.05, 1.55, D[2] - 0.1], pushK(f, A("lucky"), 0.0026, 0.006, 26), { fov: 40, roll: -0.03 });
const Rc = (f: number) => dolly([D[0] - 0.35, 1.75, D[2] + 1.7], [D[0] - 0.2, 0.95, D[2] + 0.45], pushK(f, A("unlucky"), 0.0024, 0.006, 30), { fov: 38 });
const Rd = (f: number) => dolly([D[0] - 1.6, 1.6, D[2] + 3.6], [D[0], 1.4, D[2] - 0.2], pushK(f, A("calls"), 0.0022), { fov: 42, roll: 0.03 });
const Re = (f: number) => dolly([D[0] + 0.5, 1.5, D[2] + 2.3], [D[0] + 0.05, 1.2, D[2] + 0.2], pushK(f, F(130) - 3, 0.0024, 0.006, 30), { fov: 38, roll: -0.025 });
// 13 heli: a helicopter over the hero hut winching a man up; more helicopters over the colony
const Ca = (f: number) => dolly([H0[0] + 14, 6.5, H0[2] + 16], [H0[0] - 1, 7.0, H0[2] - 1], pushK(f, A("heli"), 0.0022, 0.005, 30), { fov: 46 });
// 14 angels: from the roof up at a helicopter passing over, the kid waving
const Ga = (f: number) => dolly([H0[0] + 3.4, 3.8, H0[2] + 4.2], [H0[0] - 1, 8.5, H0[2] - 4], pushK(f, A("angels"), 0.0024), { fov: 52, roll: 0.04 });
// 15 memorial: quiet high wide at dusk over the still water
const Oa = (f: number) => zoom([34, 12, 70], [0, 1, 4], 44, pushK(f, A("memorial"), 0.0012));
// 16 law (1968): soldiers and volunteers sandbagging a dike crest by day
const La = (f: number) => dolly([30, DIKE_H + 1.6, -2.6], [22, DIKE_H + 0.9, -6.8], pushK(f, A("law"), 0.0024, 0.005, 30), { fov: 44, roll: -0.03 });
// 17 end (1976): the new higher dike, the river right up to it; crane up over the dry colony at "held"
const Za = (f: number) => dolly([-20, 3.2, 22], [-6, 6.6, -9], pushK(f, A("end"), 0.002), { fov: 48 });
const CRANE: V3[] = [[-10, 22, 40], [-4, 34, 70], [4, 2, 4]];
const Zb = (f: number): Shot => {
  const f0 = F(187) - 3, a = Za(f0), s = glide((f - f0) / Math.max(30, TOTAL - f0 - 6)), r = 1 - s, [C, B, L] = CRANE;
  return { pos: [0, 1, 2].map((i) => r * r * a.pos[i] + 2 * s * r * C[i] + s * s * B[i]) as V3,
    look: [0, 1, 2].map((i) => a.look[i] + (L[i] - a.look[i]) * s) as V3, fov: (a.fov ?? 48) + (50 - (a.fov ?? 48)) * s, roll: 0 };
};

const CAMS: Record<number, Key[]> = {
  [SID.hook]: [{ f: 0, s: Ka }],
  [SID.est]: [{ f: A("est"), s: Ea }, { f: F(18) - 3, cut: true, s: Eb }],
  [SID.funnel]: [{ f: A("funnel"), s: Fa }, { f: F(38) - 3, cut: true, s: Fb }],
  [SID.huts]: [{ f: A("huts"), s: Ha }, { f: F(60) - 3, cut: true, s: Hb }],
  [SID.night]: [{ f: A("night"), s: Na }],
  [SID.spill]: [{ f: A("spill"), s: Sa }],
  [SID.break]: [{ f: A("break"), s: Ba }, { f: F(85) - 3, cut: true, s: Bb }],
  [SID.morning]: [{ f: A("morning"), s: Ma }, { f: F(98) - 3, cut: true, s: Mb }],
  [SID.schmidt]: [{ f: A("schmidt"), s: Ra }],
  [SID.lucky]: [{ f: A("lucky"), s: Rb }],
  [SID.unlucky]: [{ f: A("unlucky"), s: Rc }],
  [SID.calls]: [{ f: A("calls"), s: Rd }, { f: F(130) - 3, cut: true, s: Re }],
  [SID.heli]: [{ f: A("heli"), s: Ca }],
  [SID.angels]: [{ f: A("angels"), s: Ga }],
  [SID.memorial]: [{ f: A("memorial"), s: Oa }],
  [SID.law]: [{ f: A("law"), s: La }],
  [SID.end]: [{ f: A("end"), s: Za }, { f: F(187) - 3, cut: true, s: Zb }],
};

// impact kicks (time, strength): the breach, the phone slam
const KICKS: [number, number][] = [[TBR, 1.4], [W(86), 0.5], [W(127), 0.45]];
export const kickAt = (t: number) => {
  let a = 0;
  for (const [t0, g] of KICKS) {
    const n = Math.floor((t - t0) * FPS + 1e-6);
    if (n >= 0 && n < 7) a += g * (n % 2 ? -1 : 1) * (1 - n / 7) ** 1.5;
  }
  return a;
};
export const camAt = (id: number, f: number): Cam => {
  const c = run(CAMS[id], f), a = kickAt(T(f));
  if (!a) return c;
  const d: V3 = [c.look[0] - c.pos[0], c.look[1] - c.pos[1], c.look[2] - c.pos[2]];
  const L = Math.hypot(...d), h = Math.hypot(d[0], d[2]) || 1;
  const m = (3 / 640) * Math.tan((c.fov * Math.PI) / 360) * L * a;
  return { ...c, look: [c.look[0] - (d[2] / h) * m, c.look[1] + 0.6 * m, c.look[2] + (d[0] / h) * m], roll: c.roll + a * 0.004 };
};
export const keyEnd = (id: number, f: number) => {
  let e = 0;
  for (const k of CAMS[id]) if (f >= k.f) e = k.f + (k.cut ? 0 : k.dur ?? 24);
  return Math.max(f, e);
};

// ---------------- helicopters ----------------
/** a helicopter: position, heading (yaw, rad) and winch line length (0 = none) at film time t in shot id */
export type Heli = { pos: V3; yaw: number; line: number; bank: number };
export const helisAt = (id: number, t: number): Heli[] => {
  const s = SHOTS[id - 1];
  if (s.set === "heli") {
    const u = t - W(140);
    return [
      { pos: [H0[0] - 0.6, 11.2 + 0.15 * Math.sin(t * 1.3), H0[2] - 0.6], yaw: 0.6, line: 7.6 - 2.6 * smooth(u / 3.2), bank: 0.03 * Math.sin(t) },
      { pos: [-30 + 4 * u, 17, -14], yaw: -1.4, line: 0, bank: 0.08 },
      { pos: [50 - 3 * u, 22, 36], yaw: 1.9, line: 0, bank: -0.06 },
      { pos: [-70, 15, 40 + 2 * u], yaw: 0.2, line: 4.5, bank: 0 },
    ];
  }
  if (s.set === "angels") {
    const u = t - W(151);
    return [
      { pos: [H0[0] + 18 - 6.2 * u, 12.5, H0[2] - 9 + 1.4 * u], yaw: -1.35, line: 0, bank: 0.1 },
      { pos: [-40 + 3 * u, 20, -20], yaw: 1.6, line: 0, bank: -0.05 },
    ];
  }
  if (s.set === "memorial") return [{ pos: [-60 + 2.5 * (t - W(156)), 24, 20], yaw: -1.6, line: 0, bank: 0 }];
  return [];
};

// ---------------- lens ----------------
export type Dof = { f: number; dur?: number; cInf: number; focus?: (f: number) => V3 };
export const DOF: Dof[] = [
  { f: 0, cInf: 9, focus: () => [H0[0] - 0.5, 3.6, H0[2]] }, // hook: the family on the roof
  { f: A("est"), cInf: 0 },
  { f: F(18) - 3, cInf: 6, focus: () => [-4, DIKE_H + 1.4, -6.2] },
  { f: A("funnel"), cInf: 10 },
  { f: F(38) - 3, cInf: 14 },
  { f: A("huts"), cInf: 10, focus: () => [H0[0] + 0.8, 1.5, H0[2] + 2.4] },
  { f: F(60) - 3, cInf: 0 },
  { f: A("night"), cInf: 12, focus: () => [H0[0] + 0.6, 1.4, H0[2] + 1.75] },
  { f: A("spill"), cInf: 0 },
  { f: F(98) - 3, cInf: 12, focus: () => [H0[0] - 0.4, 3.9, H0[2] + 0.2] },
  { f: A("schmidt"), cInf: 11, focus: () => [D[0], 1.6, D[2] - 0.35] },
  { f: A("unlucky"), cInf: 14 },
  { f: A("calls"), cInf: 11, focus: () => [D[0], 1.6, D[2] - 0.35] },
  { f: A("heli"), cInf: 0 },
  { f: A("angels"), cInf: 7, focus: () => [H0[0] + 0.3, 4.2, H0[2] + 0.6] },
  { f: A("memorial"), cInf: 0 },
  { f: A("law"), cInf: 9, focus: () => [23, DIKE_H + 0.9, -6.6] },
  { f: A("end"), cInf: 6, focus: () => [-8, DIKE_H * 1.28 + 1.4, -7] },
  { f: F(187) - 3, dur: 30, cInf: 0 },
];
export const dofAt = (f: number) => {
  let i = 0; while (i + 1 < DOF.length && f >= DOF[i + 1].f) i++;
  const d = DOF[i], p = DOF[Math.max(0, i - 1)];
  const k = d.dur ? Math.min(1, (f - d.f) / d.dur) : 1;
  return { cInf: p.cInf + (d.cInf - p.cInf) * k, focus: d.focus };
};
export const focusAt = (id: number, f: number): V3 => {
  const d = dofAt(f);
  return d.focus ? d.focus(f) : camAt(id, f).look;
};

export type Fg = { a: number; b: number; kit: string; pos: V3; s?: number; yaw?: number };
export const FOREGROUND: Fg[] = [
  // the garden at dusk: a bush in the bottom corner
  { a: A("huts"), b: F(60) - 3, kit: "plant_bushDetailed", pos: [H0[0] + 3.6, 0, H0[2] + 7.2], s: 1.0, yaw: 0.4 },
];
