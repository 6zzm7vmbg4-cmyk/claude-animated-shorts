// Timeline of the Köpenick short ("The Captain of Köpenick"): every shot, camera key, kick and reaction is tied to a
// WORD of the voice-over (words.json, [{w, s, e}] in seconds), so a new voice only means a new words.json.
// One small Prussian town (x along the high street, +z toward the south houses): the red-brick town hall with its
// tower on the north side, the railway station to the east, and the "Berlin" corners to the west (police office,
// junk dealer, the marching squad, the prison, the wax museum). Camera grammar as in the bridge short: smootherstep
// glides, creeping push-ins, hard cuts on big reframes, 7-frame flip kicks on impacts.
import WORDS from "./words.json";

export const FPS = 30;
export type V3 = [number, number, number];
export const D0 = 0; // street level

type Word = { w: string; s: number; e: number };
const WD = WORDS as Word[];
/** onset of word i in seconds, and its frame */
export const W = (i: number) => WD[Math.max(0, Math.min(i, WD.length - 1))].s;
export const WE = (i: number) => WD[Math.max(0, Math.min(i, WD.length - 1))].e;
export const WF = (i: number) => Math.round(W(i) * FPS);
export const VOICE_END = WD[WD.length - 1].e;
export const TOTAL = Math.round((VOICE_END + 2.4) * FPS);

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
export const easeOut = (u: number) => 1 - (1 - clamp01(u)) ** 4;

// ---------------- the places ----------------
export const HALL_Z = -10; // town hall front facade (faces +z), x in [-15, 15]
export const DOOR: V3 = [3, 0, HALL_Z]; // main portal
export const TOWER_X = -10;
export const TABLE: V3 = [8.2, 0, -7.6]; // the treasury table in the forecourt
export const BOARD: V3 = [-1.4, 1.75, HALL_Z + 0.06]; // directory of offices beside the portal
export const OFFICE: V3 = [-62, 0, HALL_Z]; // Berlin police office door
export const JUNK: V3 = [-84, 0, 5.2]; // second-hand dealer's stall
export const SQUAD_X = -102; // where the squad halts
export const PLAT_Y = 0.55; // station platform height
export const PLAT_Z0 = -10, PLAT_Z1 = -6.4, TRACK_Z = -12.6;
export const PRISON: V3 = [-122, 0, HALL_Z];
export const WAX: V3 = [-36.8, 0, 6.5];
export const KAISER: V3 = [-4.5, 0, -7.4];
export const LUX: V3 = [36, 0, 5.4];
export const WHARF_Z = -70; // river edge behind the town
export const WATER_Y = -1.2;

// ---------------- shots ----------------
export type Light = "day" | "golden";
export type Scene = "hook" | "voigt" | "junk" | "squad" | "train" | "hall" | "cash" | "order" | "nopass" | "vest" | "prussia"
  | "station" | "caught" | "prison" | "laugh" | "wax" | "lux";
export type ShotDef = { id: number; a: number; b: number; light: Light; set: Scene };
/** shot cut points: the cut lands 3 frames before its word */
const cutAt = (i: number) => WF(i) - 3;
const CUTS: [Scene, number][] = [
  ["hook", 0], ["voigt", 16], ["junk", 30], ["squad", 41], ["train", 56], ["hall", 69], ["cash", 81], ["order", 96], ["nopass", 102],
  ["vest", 112], ["prussia", 127], ["station", 136], ["caught", 144], ["prison", 156], ["laugh", 160], ["wax", 170], ["lux", 185],
];
const LIGHT: Partial<Record<Scene, Light>> = { lux: "golden" };
export const SHOTS: ShotDef[] = CUTS.map(([set, wi], k) => ({
  id: k + 1, a: k === 0 ? 0 : cutAt(wi), b: k + 1 < CUTS.length ? cutAt(CUTS[k + 1][1]) : TOTAL, light: LIGHT[set] ?? "day", set,
}));
export const SID: Record<Scene, number> = Object.fromEntries(SHOTS.map((s) => [s.set, s.id])) as Record<Scene, number>;
/** crossfades (frames) at place/time changes */
export const XFADE: Record<number, number> = { [SID.caught]: 10, [SID.prison]: 8, [SID.laugh]: 8, [SID.wax]: 10, [SID.lux]: 12 };
export const FLASH_AT = SHOTS[1].a;

export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];
export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (const s of SHOTS) {
    const x = XFADE[s.id];
    if (x && f >= s.a - x / 2 && f < s.a + x / 2) return [{ id: s.id - 1, alpha: 1 }, { id: s.id, alpha: (f - (s.a - x / 2) + 1) / (x + 1) }];
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};
export const t0Of = (s: Scene) => SHOTS[SID[s] - 1].a / FPS;

// ---------------- motion paths shared by cast + camera ----------------
/** hook: the captain marching his squad along the high street past the town hall (+x) */
export const hookCaptX = (t: number) => -9.5 + 1.25 * t;
/** squad: the soldiers march toward -x and halt on "stops" */
export const squadX = (t: number) => SQUAD_X + 1.4 * Math.max(0, W(42) + 0.1 - t);
/** prussia: the captain strolls along the south sidewalk */
export const prussiaX = (t: number) => 18.5 + 1.1 * (t - t0Of("prussia"));
/** vest: the hi-vis man walks to the portal */
export const vestPos = (t: number): V3 => {
  const u = smooth((t - t0Of("vest") - 0.2) / 3.4);
  return [-2.5 + (DOOR[0] - 0.3 + 2.5) * u, 0, -5.6 + (HALL_Z + 0.7 + 5.6) * u];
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
// 1 hook: low across the street, the squad marching past the town hall; then alongside the captain on "second-hand coat"
const H1a = (f: number) => dolly([7.5, 1.25, 3.6], [-8, 3.0, -0.4], pushK(f, 0, 0.0022), { fov: 50 });
const H1b = (f: number) => { const x = hookCaptX(T(f)); return dolly([x + 3.0, 1.5, 4.4], [x - 0.2, 1.45, 0.9], pushK(f, F(9) - 3, 0.002, 0.005, 30), { fov: 38, roll: 0.035 }); };
// 2 voigt: the police office door, the clerk who will not give him papers
const V2a = (f: number) => dolly([-59.6, 1.6, -2.6], [-61.95, 1.4, -8.8], pushK(f, A("voigt"), 0.0022, 0.006, 30), { fov: 44 });
const V2b = (f: number) => dolly([-59.9, 1.62, -5.9], [-61.5, 1.62, -9.1], pushK(f, F(24) - 3, 0.002, 0.005, 30), { fov: 36, roll: -0.03 });
// 3 junk: the second-hand stall, the uniform on its rail
const J3a = (f: number) => dolly([-82.4, 1.7, -2.0], [-83.1, 1.4, 4.4], pushK(f, A("junk"), 0.0022, 0.006, 30), { fov: 50 });
// 4 squad: the squad marching down the street, the captain stepping out; closer on "nobody asks"
const S4a = (f: number) => dolly([-97.4, 1.5, 7.4], [-102.6, 1.5, 0.6], pushK(f, A("squad"), 0.002, 0.006, 30), { fov: 46 });
const S4b = (f: number) => dolly([-100.2, 1.7, 3.6], [-101.8, 1.75, 0.6], pushK(f, F(51) - 3, 0.0025), { fov: 34, roll: 0.03 });
// 5 train: the platform, the train, the soldiers; beer all round
const R5a = (f: number) => dolly([73.5, 2.0, -1.2], [80.5, 1.9, -9.2], pushK(f, A("train"), 0.002, 0.006, 30), { fov: 46 });
// 6 hall: the town hall front with guards on the doors, then the mayor led out
const H6a = (f: number) => dolly([13, 1.4, 6.2], [-4, 7.5, -10], pushK(f, A("hall"), 0.002, 0.005, 30), { fov: 54 });
const H6b = (f: number) => dolly([4.4, 1.6, -2.4], [3.0, 1.5, -7.6], pushK(f, F(77) - 3, 0.002, 0.006, 30), { fov: 40, roll: -0.03 });
// 7 cash: the treasury table; insert on the receipt
const C7a = (f: number) => dolly([9.6, 1.8, -3.2], [7.8, 1.2, -7.7], pushK(f, A("cash"), 0.0022, 0.006, 30), { fov: 44 });
const C7b = (f: number) => dolly([8.45, 1.85, -6.2], [8.15, 0.96, -7.45], pushK(f, F(93) - 3, 0.002, 0.005, 26), { fov: 32, roll: 0.03 });
// 8 order: high wide over the square, everything in its place
const O8a = (f: number) => zoom([8, 9, 6.8], [1.0, 1.6, -9], 50, pushK(f, A("order"), 0.0018));
// 9 nopass: the captain at the directory board beside the portal
const N9a = (f: number) => dolly([1.4, 1.72, -5.3], [-0.9, 1.6, -9.5], pushK(f, A("nopass"), 0.0022, 0.006, 30), { fov: 38 });
// 10 vest: the hi-vis man strolls in past the porter
const V10a = (f: number) => dolly([6.4, 1.6, -1.4], [1.6, 1.5, -8.2], pushK(f, A("vest"), 0.002), { fov: 44 });
const V10b = (f: number) => dolly([4.2, 1.6, -4.4], [3.3, 1.5, -9.2], pushK(f, F(121) - 3, 0.002, 0.006, 30), { fov: 44, roll: 0.03 });
// 11 prussia: the captain strolls the sidewalk, everyone bows and salutes
const P11a = (f: number) => { const x = prussiaX(T(f)); return dolly([x + 1.8, 1.5, -1.6], [x + 1.1, 1.4, 5.8], pushK(f, A("prussia"), 0.0018), { fov: 50 }); };
// 12 station: the platform corner where the captain becomes a shoemaker again
const T12a = (f: number) => dolly([96.0, 2.0, -1.6], [100.2, 1.8, -8.2], pushK(f, A("station"), 0.0022, 0.006, 30), { fov: 40 });
// 13 caught: ten days later, a Berlin street, the policeman and the cellmate
const K13a = (f: number) => dolly([-67.4, 1.6, 4.6], [-70.3, 1.4, -1.1], pushK(f, A("caught"), 0.0022, 0.006, 30), { fov: 46 });
// 14 prison: behind bars
const P14a = (f: number) => dolly([PRISON[0] + 1.3, 1.65, -5.4], [PRISON[0], 1.6, -9.2], pushK(f, A("prison"), 0.003), { fov: 36 });
// 15 laugh: the whole square laughing; then the Kaiser
const L15a = (f: number) => dolly([2.4, 1.6, 6.4], [1.4, 2.0, -4], pushK(f, A("laugh"), 0.0022), { fov: 50 });
const L15b = (f: number) => dolly([KAISER[0] + 1.0, 1.75, KAISER[2] + 3.6], [KAISER[0], 1.6, KAISER[2]], pushK(f, F(164) - 3, 0.0025, 0.006, 30), { fov: 38, roll: -0.03 });
// 16 wax: Voigt beside his own wax figure, signing photos
const X16a = (f: number) => dolly([WAX[0] + 1.6, 1.6, 0.4], [WAX[0] + 0.7, 1.55, WAX[2] - 0.4], pushK(f, A("wax"), 0.0022, 0.005, 30), { fov: 46 });
const X16b = (f: number) => dolly([WAX[0] + 1.9, 1.65, 2.4], [WAX[0] + 1.2, 1.45, WAX[2] - 0.5], pushK(f, F(178) - 3, 0.002, 0.005, 30), { fov: 40, roll: 0.03 });
// 17 lux: golden light, the passport at last; then a slow crane up and back for the title
const U17a = (f: number) => dolly([LUX[0] + 2.2, 1.6, 1.4], [LUX[0], 1.6, LUX[2]], pushK(f, A("lux"), 0.0022, 0.006, 30), { fov: 38 });
const U17b = (f: number): Shot => {
  const f0 = F(193) - 3, a = U17a(f0), s = glide((f - f0) / Math.max(30, TOTAL - f0 - 4));
  const B: V3 = [LUX[0] + 6, 4.5, 1.5], L: V3 = [-8, 10, -11];
  return { pos: a.pos.map((v, i) => v + (B[i] - v) * s) as V3, look: a.look.map((v, i) => v + (L[i] - v) * s) as V3, fov: 38 + 10 * s, roll: 0 };
};

const CAMS: Record<number, Key[]> = {
  [SID.hook]: [{ f: 0, s: H1a }, { f: F(9) - 3, cut: true, s: H1b }],
  [SID.voigt]: [{ f: A("voigt"), s: V2a }, { f: F(24) - 3, cut: true, s: V2b }],
  [SID.junk]: [{ f: A("junk"), s: J3a }],
  [SID.squad]: [{ f: A("squad"), s: S4a }, { f: F(51) - 3, cut: true, s: S4b }],
  [SID.train]: [{ f: A("train"), s: R5a }],
  [SID.hall]: [{ f: A("hall"), s: H6a }, { f: F(77) - 3, cut: true, s: H6b }],
  [SID.cash]: [{ f: A("cash"), s: C7a }, { f: F(93) - 3, cut: true, s: C7b }],
  [SID.order]: [{ f: A("order"), s: O8a }],
  [SID.nopass]: [{ f: A("nopass"), s: N9a }],
  [SID.vest]: [{ f: A("vest"), s: V10a }, { f: F(121) - 3, cut: true, s: V10b }],
  [SID.prussia]: [{ f: A("prussia"), s: P11a }],
  [SID.station]: [{ f: A("station"), s: T12a }],
  [SID.caught]: [{ f: A("caught"), s: K13a }],
  [SID.prison]: [{ f: A("prison"), s: P14a }],
  [SID.laugh]: [{ f: A("laugh"), s: L15a }, { f: F(164) - 3, cut: true, s: L15b }],
  [SID.wax]: [{ f: A("wax"), s: X16a }, { f: F(178) - 3, cut: true, s: X16b }],
  [SID.lux]: [{ f: A("lux"), s: U17a }, { f: F(193) - 3, s: U17b, dur: 2 }],
};

// impact kicks (time, strength): the halt, the arrest, the money, the stamp of the receipt, the vanishing puff, the arrest
const KICKS: [number, number][] = [[W(42), 0.5], [W(78), 0.7], [W(86), 0.4], [W(93) + 0.35, 0.45], [W(143), 0.5], [W(150), 0.6], [W(158), 0.5]];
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

// ---------------- lens ----------------
export type Dof = { f: number; dur?: number; cInf: number; focus?: (f: number) => V3 };
export const DOF: Dof[] = [
  { f: 0, cInf: 4, focus: (f) => [hookCaptX(T(f)), 1.6, 1.0] },
  { f: F(9) - 3, cInf: 13, focus: (f) => [hookCaptX(T(f)), 1.65, 1.0] },
  { f: A("voigt"), cInf: 11, focus: () => [-62.2, 1.65, -8.4] },
  { f: F(24) - 3, cInf: 13, focus: () => [-61.4, 1.65, -9.3] },
  { f: A("junk"), cInf: 11, focus: () => [-83.2, 1.6, 4.2] },
  { f: A("squad"), cInf: 8, focus: () => [SQUAD_X, 1.65, 0.8] },
  { f: F(51) - 3, cInf: 13, focus: () => [SQUAD_X + 0.2, 1.75, 0.4] },
  { f: A("train"), cInf: 8, focus: () => [79, 2.2, -8.0] },
  { f: A("hall"), cInf: 0 },
  { f: F(77) - 3, cInf: 12, focus: () => [3.1, 1.65, -7.6] },
  { f: A("cash"), cInf: 11, focus: () => [7.6, 1.55, -7.5] },
  { f: F(93) - 3, cInf: 14, focus: () => [8.15, 0.96, -7.45] },
  { f: A("order"), cInf: 0 },
  { f: A("nopass"), cInf: 12, focus: () => [-0.6, 1.7, -9.0] },
  { f: A("vest"), cInf: 8 },
  { f: F(121) - 3, cInf: 12 },
  { f: A("prussia"), cInf: 7, focus: (f) => [prussiaX(T(f)), 1.6, 5.0] },
  { f: A("station"), cInf: 10, focus: () => [100.2, 2.2, -8.2] },
  { f: A("caught"), cInf: 11, focus: () => [-70.3, 1.6, -1.2] },
  { f: A("prison"), cInf: 12, focus: () => [PRISON[0], 1.65, -9.3] },
  { f: A("laugh"), cInf: 0 },
  { f: F(164) - 3, cInf: 13, focus: () => [KAISER[0], 1.7, KAISER[2]] },
  { f: A("wax"), cInf: 10, focus: () => [WAX[0] + 0.6, 1.8, WAX[2] - 0.2] },
  { f: F(178) - 3, cInf: 12, focus: () => [WAX[0] + 1.0, 1.5, WAX[2] - 0.4] },
  { f: A("lux"), cInf: 12, focus: () => [LUX[0], 1.65, LUX[2]] },
  { f: F(193) - 3, dur: 40, cInf: 0 },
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
  // the junk stall: a hand cart at the frame edge
  { a: A("junk"), b: A("squad"), kit: "cart", pos: [-81.6, 0, 1.6], s: 1.0, yaw: 0.7 },
  // the Luxembourg street: a bush in the corner until the crane starts
  { a: A("lux"), b: F(193) - 3, kit: "plant_bushDetailed", pos: [LUX[0] + 2.9, 0, 3.2], s: 0.9, yaw: 0.4 },
];
