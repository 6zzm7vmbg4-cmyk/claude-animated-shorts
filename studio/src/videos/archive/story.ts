// Timeline of the Cologne archive short ("The Archive That Fell Into a Hole"): every shot, camera key, kick and
// reaction is tied to a WORD of the voice-over (words.json, [{w, s, e}] in seconds).
// Story physics: on "drops" the archive (three slabs) sinks and tips toward the railway pit, the two neighbouring
// houses follow a beat later; a rubble funnel replaces them under the dust. Underground beats are told on a painted
// cut-away face (the "section" set) placed west of the archive at x = XS.
import WORDS from "./words.json";

export const FPS = 30;
export type V3 = [number, number, number];
export const D0 = 0; // street level

type Word = { w: string; s: number; e: number };
const WD = WORDS as Word[];
export const W = (i: number) => WD[Math.max(0, Math.min(i, WD.length - 1))].s;
export const WE = (i: number) => WD[Math.max(0, Math.min(i, WD.length - 1))].e;
export const WF = (i: number) => Math.round(W(i) * FPS);
export const VOICE_END = WD[WD.length - 1].e;
export const TOTAL = Math.round((VOICE_END + 1.8) * FPS);

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
export const easeOut = (u: number) => 1 - (1 - clamp01(u)) ** 4;

// ---------------- the place (Severinstrasse runs along x; the archive's front faces -z) ----------------
export const FRONT_Z = 8; // building fronts on the archive side
export const SOUTH_Z = -12; // building fronts across the street
export const ARCH = { x0: -9, x1: 9, z0: 8, z1: 24, h: 21 }; // the archive block
export const HOUSES = [{ x0: 9.3, x1: 15.8, h: 15.4 }, { x0: 16.1, x1: 22.6, h: 16.6 }]; // the two houses that went with it
export const PIT = { x0: -8, x1: 34, z0: -4, z1: 3, d: 27, wt: 1.2 }; // the railway pit in the street (walls 1.2 m)
export const CRATER = { x0: -9.6, x1: 22.9, z0: PIT.z1 + PIT.wt, z1: 25 };
export const GAP: V3 = [0, -28, PIT.z1 + PIT.wt / 2]; // the flaw in the archive-side wall, 26-30 m down
export const GW_Y = -9; // groundwater level (section diagram)
export const XS = -10.6; // the cut-away face (section set) stands here, facing -x
export const CLOCK: V3 = [-13.5, 4.1, 5.6]; // street clock on a post (13:58)
export const CRANE: V3 = [40, 0, -8.5];
export const FREEZER: V3 = [-31, 0, -8.6]; // freezer container, long side along x, door facing +x
export const INT: V3 = [-220, 0, -320]; // the archive stacks / the restorers' workshop (an open-top interior set)
export const DESK: V3 = [INT[0] + 6, 0, INT[2] + 9]; // restorer's table
export const BEACH: V3 = [320, 0, -340]; // the sandcastle (analogy), sea toward -z
export const WATER_Y = -7; // groundwater standing in the pit after the collapse

// ---------------- the collapse (s = seconds after the first slab lets go) ----------------
export const CT = W(92) - 0.1; // just before "drops"
const fall = (u: number, dmax: number) => (u <= 0 ? 0 : Math.min(dmax, 0.5 * 7.5 * u * u));
/** archive slab k (0 west .. 2 east): [drop, tilt toward the pit (rad)] */
export const slabFall = (s: number, k: number): [number, number] => {
  const u = s - [0.1, 0, 0.22][k];
  return [fall(u, 19), u <= 0 ? 0 : Math.min(0.55, 0.16 * u * u) * [0.9, 1, 0.8][k]];
};
/** neighbouring house i: [drop, tilt toward the archive (rad)] */
export const houseFall = (s: number, i: number): [number, number] => {
  const u = s - (0.55 + 0.3 * i);
  return [fall(u, 14), u <= 0 ? 0 : Math.min(0.42, 0.14 * u * u)];
};
/** 0 .. 1: the rubble funnel rises out of the dust */
export const rubbleUp = (s: number) => smooth((s - 1.0) / 1.6);
/** rubble surface height (inside the crater and the pit), metres */
export const rubbleH = (x: number, z: number) => {
  const inPit = x > PIT.x0 && x < PIT.x1 && z > PIT.z0 && z < PIT.z1;
  const inCr = x > CRATER.x0 && x < CRATER.x1 && z >= PIT.z1 - 0.01 && z < CRATER.z1;
  if (!inPit && !inCr) return -0.4;
  const g = (cx: number, cz: number, sx: number, sz: number) => Math.exp(-(((x - cx) / sx) ** 2) - (((z - cz) / sz) ** 2));
  const n = 0.35 * Math.sin(x * 1.3 + z * 0.7) * Math.sin(z * 1.1 - x * 0.4) + 0.2 * Math.sin(x * 3.1 - z * 2.3);
  if (inPit) return -11 + 9.5 * smooth((x + 2) / 16) - 3 * smooth((x - 26) / 6) + 3.5 * g(8, 0, 6, 4) + n;
  const ex = Math.min(x - CRATER.x0, CRATER.x1 - x, CRATER.z1 - z);
  const base = -Math.min(5.5, ex * 0.75) - 2.5 * g(2, 5, 7, 3);
  return base + 5.8 * g(1, 13, 8, 6) + 4.2 * g(14, 15, 5, 6) + 3.4 * g(19, 10, 4, 4) + n;
};

// ---------------- shots ----------------
export type Light = "day" | "golden";
export type Site = "pre" | "falling" | "after"; // state of the street
export type Scene = "hook" | "est" | "pit" | "section" | "warn" | "fall" | "mourn" | "sand" | "ww2" | "site" | "dig" | "freeze"
  | "restore" | "court" | "pay" | "end" | "finale";
export type ShotDef = { id: number; a: number; b: number; light: Light; set: Scene; tau: (t: number) => number; site: Site };
const cutAt = (i: number) => WF(i) - 3;
const CUTS: [Scene, number][] = [
  ["hook", 0], ["est", 13], ["pit", 22], ["section", 35], ["warn", 77], ["fall", 85], ["mourn", 101], ["sand", 108], ["ww2", 125],
  ["site", 136], ["dig", 142], ["freeze", 150], ["restore", 157], ["court", 164], ["pay", 175], ["end", 182], ["finale", 187],
];
const real = (t: number) => t;
const TAU: Partial<Record<Scene, (t: number) => number>> = {
  hook: (t) => CT - 0.5 + 0.62 * t, // flash-forward, slowed: the archive going down
  mourn: (t) => CT + 40 + t, ww2: (t) => CT + 9e5 + t, site: (t) => CT + 9e5 + t, dig: (t) => CT + 9e5 + t,
  freeze: (t) => CT + 9e5 + t, court: (t) => CT + 9e5 + t, pay: (t) => CT + 9e5 + t, end: (t) => CT + 9e5 + t,
  finale: (t) => CT + 9e5 + t,
};
const META: Record<Scene, { light: Light; site: Site }> = {
  hook: { light: "day", site: "falling" }, est: { light: "day", site: "pre" }, pit: { light: "day", site: "pre" },
  section: { light: "day", site: "pre" }, warn: { light: "day", site: "pre" }, fall: { light: "day", site: "falling" },
  mourn: { light: "day", site: "after" }, sand: { light: "golden", site: "pre" }, ww2: { light: "day", site: "after" },
  site: { light: "day", site: "after" }, dig: { light: "day", site: "after" }, freeze: { light: "day", site: "after" },
  restore: { light: "day", site: "after" }, court: { light: "day", site: "after" }, pay: { light: "day", site: "after" },
  end: { light: "golden", site: "after" }, finale: { light: "golden", site: "after" },
};
export const SHOTS: ShotDef[] = CUTS.map(([set, wi], k) => ({
  id: k + 1, a: k === 0 ? 0 : cutAt(wi), b: k + 1 < CUTS.length ? cutAt(CUTS[k + 1][1]) : TOTAL,
  tau: TAU[set] ?? real, ...META[set], set,
}));
export const SID: Record<Scene, number> = Object.fromEntries(SHOTS.map((s) => [s.set, s.id])) as Record<Scene, number>;
export const XFADE: Record<number, number> = { [SID.mourn]: 12, [SID.sand]: 10, [SID.ww2]: 10, [SID.restore]: 8, [SID.end]: 12, [SID.finale]: 10 };
export const FLASH_AT = SHOTS[1].a;

export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];
export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (const s of SHOTS) {
    const x = XFADE[s.id];
    if (x && f >= s.a - x / 2 && f < s.a + x / 2) return [{ id: s.id - 1, alpha: 1 }, { id: s.id, alpha: (f - (s.a - x / 2) + 1) / (x + 1) }];
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};
/** story seconds after the collapse for shot id at film time t (negative = before) */
export const sAt = (id: number, t: number) => {
  const s = SHOTS[id - 1];
  if (s.site === "pre") return -100;
  if (s.site === "after") return Math.max(60, s.tau(t) - CT);
  return s.tau(t) - CT;
};

// ---- the underground story on the section face (0..1 stages, by word) ----
/** water through the gap (0..1) */
export const seepAt = (t: number) => smooth((t - W(51) + 0.1) / 1.6);
/** sand carried with it: pile on the pit floor (0..1) */
export const sandAt = (t: number) => smooth((t - W(55)) / 2.5);
/** the hollow under the street (0..1) and under the archive (0..1) */
export const voidStreet = (t: number) => smooth((t - W(56) + 0.1) / 2.2);
export const voidArch = (t: number) => smooth((t - W(60) + 0.1) / 2.4);
/** cracking in the facade before the fall */
export const crackAt = (t: number) => smooth((t - W(79) + 0.1) / 0.6);
/** the beach: wave in (0..1..0), the castle's drop (0..1) */
export const waveAt = (t: number) => {
  const a = W(115) - 0.2, b = W(117) + 0.3;
  if (t < a) return 0; if (t < a + 0.8) return smooth((t - a) / 0.8); if (t < b) return 1; return 1 - smooth((t - b) / 1.2);
};
export const castleDrop = (t: number) => smooth((t - W(124) + 0.05) / 0.22);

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
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const F = WF;
const A = (sc: Scene) => SHOTS[SID[sc] - 1].a;

// 1 hook: across the street, low; the archive sinks into the ground (slowed); closer on "hole"
const H1a = (f: number) => dolly([-34, 3.0, -30], [5, 8.5, 12], pushK(f, 0, 0.0022), { fov: 48 });
const H1b = (f: number) => dolly([-20, 20, -34], [6, 0, 10], pushK(f, F(10) - 3, 0.002, 0.006, 26), { fov: 50, roll: 0.035 });
// 2 establishing: aerial over the old town with the cathedral behind; then inside the stacks
const E2a = (f: number) => zoom([-78, 64, -96], [4, 6, 14], 44, pushK(f, A("est"), 0.0018));
const E2b = (f: number) => dolly(add(INT, [0.4, 1.8, -9.6]), add(INT, [0, 1.4, 4]), pushK(f, F(18) - 3, 0.0025, 0.006, 30), { fov: 46 });
// 3 the pit: over the edge, looking down 27 m
const P3a = (f: number) => dolly([-6, 9, -11], [8, -14, 0], pushK(f, A("pit"), 0.0022), { fov: 50 });
const P3b = (f: number) => dolly([-3.5, 3.2, -1.8], [6, -24, 1.0], pushK(f, F(32) - 3, 0.002, 0.006, 30), { fov: 54, roll: -0.03 });
// 4 section: the cut-away, whole depth; close on the gap; pull back as the hollow spreads
const S4a = (f: number) => dolly([XS - 44, -11.5, 2.5], [XS, -11.5, 2.5], pushK(f, A("section"), 0.0016), { fov: 44 });
const S4b = (f: number) => dolly([XS - 15, -27, 2.4], [XS, -27, 2.4], pushK(f, F(46) - 3, 0.0022), { fov: 42 });
const S4c = (f: number) => dolly([XS - 30, -17, 6.5], [XS, -17, 6.5], pushK(f, F(56) - 3, 0.002), { fov: 44 });
const S4d = (f: number) => dolly([XS - 42, -8, 11.5], [XS, -8, 11.5], pushK(f, F(60) - 3, 0.0018), { fov: 44, roll: 0.03 });
// "so what holds a building up?" wide: the whole archive over its hollow; punch in on "Nothing."
const S4e = (f: number) => dolly([XS - 58, -1, 12], [XS, -1, 12], pushK(f, F(65) - 3, 0.0015, 0.007, 26) * pushK(f, F(76) - 2, 0, 0.008, 24), { fov: 46 });
// 5 the warning: across the pit at the facade; then down the sidewalk as everyone comes out
const W5a = (f: number) => dolly([-10.8, 1.8, 3.9], [-3.0, 2.6, 6.4], pushK(f, A("warn"), 0.0024, 0.006, 26), { fov: 50 });
const W5b = (f: number) => dolly([13, 1.6, 5.6], [0, 1.5, 6.6], pushK(f, F(82) - 3, 0.0022), { fov: 40, roll: 0.03 });
// 6 13:58: the street clock; the fall seen from down the street
const K6a = (f: number) => dolly(add(CLOCK, [1.6, -0.3, -2.2]), CLOCK, pushK(f, A("fall"), 0.003), { fov: 30 });
const K6b = (f: number) => dolly([38, 3.5, -34], [6, 7, 12], pushK(f, F(90) - 3, 0.0018), { fov: 46 });
const K6c = (f: number) => dolly([42, 6, -24], [18, 4, 14], pushK(f, F(96) - 3, 0.002, 0.005, 30), { fov: 46, roll: -0.035 });
// 7 quiet: high wide over the funnel; then the candles at the fence
const M7a = (f: number) => zoom([-24, 30, -38], [7, -1, 12], 44, pushK(f, A("mourn"), 0.0012));
const M7b = (f: number) => dolly([15.0, 0.6, -7.5], [15.4, 0.3, -6.0], pushK(f, F(104) - 3, 0.0018), { fov: 34 });
// 8 the sandcastle (golden): low beside it, the sea behind
const B8a = (f: number) => dolly(add(BEACH, [0.9, 0.55, 3.0]), add(BEACH, [-0.15, 0.35, 0]), pushK(f, A("sand"), 0.0022), { fov: 40 });
const B8b = (f: number) => dolly(add(BEACH, [0.6, 0.5, 2.4]), add(BEACH, [-0.1, 0.3, 0]), pushK(f, F(119) - 3, 0.002, 0.006, 26), { fov: 38, roll: 0.03 });
// 9 a charter in the rubble
export const CHARTER: V3 = [3.0, 0, 11.4];
const C9a = (f: number) => {
  const y = rubbleH(CHARTER[0], CHARTER[2]);
  return dolly([CHARTER[0] + 0.5, y + 0.9, CHARTER[2] - 1.9], [CHARTER[0], y + 0.35, CHARTER[2]], pushK(f, A("ww2"), 0.0025), { fov: 36 });
};
// 10 the building site next door: wide, crane and pit
const S10a = (f: number) => dolly([52, 16, -36], [10, -2, 4], pushK(f, A("site"), 0.002, 0.005, 26), { fov: 46 });
// 11 digging out: the chain of hands on the rubble; then the pit water
const D11a = (f: number) => dolly([5, 4.5, -8.5], [6, 1.5, 9], pushK(f, A("dig"), 0.002), { fov: 44 });
const D11b = (f: number) => dolly([-6.8, 3.2, -4.7], [-4.6, WATER_Y + 0.6, 0.2], pushK(f, F(146) - 3, 0.002, 0.005, 26), { fov: 46, roll: 0.03 });
// 12 the freezer
const Z12a = (f: number) => dolly(add(FREEZER, [7.5, 1.6, -5.2]), add(FREEZER, [2.2, 1.3, 0]), pushK(f, A("freeze"), 0.0022), { fov: 42 });
const Z12b = (f: number) => dolly(add(FREEZER, [6.8, 1.5, -4.4]), add(FREEZER, [3.0, 1.2, 0]), pushK(f, F(155) - 3, 0.002, 0.005, 26), { fov: 40 });
// 13 the workshop: the restorer at her table
const R13a = (f: number) => dolly(add(DESK, [0.35, 1.9, -2.5]), add(DESK, [0.1, 1.15, 0.35]), pushK(f, A("restore"), 0.0024, 0.005, 26), { fov: 42 });
// 14 the court: the judge at the pit points at the archive-side wall
const J14a = (f: number) => dolly([-17.5, 1.8, -4.2], [-7, 0.8, 2.2], pushK(f, A("court"), 0.0022, 0.005, 26), { fov: 42 });
// 15 the builders pay
const Y15a = (f: number) => dolly([45.6, 1.7, -13.2], [48.6, 1.6, -7.4], pushK(f, A("pay"), 0.0022, 0.006, 30), { fov: 40 });
// 16 end: golden wide over the site; then the workshop, rising
const N16a = (f: number) => zoom([-30, 14, -36], [8, 2, 12], 44, pushK(f, A("end"), 0.0016));
const N16b = (f: number) => {
  const f0 = A("finale"), u = glide((f - f0) / Math.max(30, TOTAL - f0));
  return { pos: add(DESK, [0.3 + 0.5 * u, 1.7 + 2.3 * u, -2.1 - 1.5 * u]), look: add(DESK, [0.05, 1.0 + 0.2 * u, 0.3]), fov: 40 + 6 * u, roll: 0 };
};

const CAMS: Record<number, Key[]> = {
  [SID.hook]: [{ f: 0, s: H1a }, { f: F(10) - 3, cut: true, s: H1b }],
  [SID.est]: [{ f: A("est"), s: E2a }, { f: F(18) - 3, cut: true, s: E2b }],
  [SID.pit]: [{ f: A("pit"), s: P3a }, { f: F(32) - 3, cut: true, s: P3b }],
  [SID.section]: [{ f: A("section"), s: S4a }, { f: F(46) - 3, cut: true, s: S4b }, { f: F(56) - 3, dur: 30, s: S4c }, { f: F(60) - 3, dur: 34, s: S4d }, { f: F(65) - 3, dur: 36, s: S4e }],
  [SID.warn]: [{ f: A("warn"), s: W5a }, { f: F(82) - 3, cut: true, s: W5b }],
  [SID.fall]: [{ f: A("fall"), s: K6a }, { f: F(90) - 3, cut: true, s: K6b }, { f: F(96) - 3, dur: 28, s: K6c }],
  [SID.mourn]: [{ f: A("mourn"), s: M7a }, { f: F(104) - 3, cut: true, s: M7b }],
  [SID.sand]: [{ f: A("sand"), s: B8a }, { f: F(119) - 3, cut: true, s: B8b }],
  [SID.ww2]: [{ f: A("ww2"), s: C9a }],
  [SID.site]: [{ f: A("site"), s: S10a }],
  [SID.dig]: [{ f: A("dig"), s: D11a }, { f: F(146) - 3, cut: true, s: D11b }],
  [SID.freeze]: [{ f: A("freeze"), s: Z12a }, { f: F(155) - 3, cut: true, s: Z12b }],
  [SID.restore]: [{ f: A("restore"), s: R13a }],
  [SID.court]: [{ f: A("court"), s: J14a }],
  [SID.pay]: [{ f: A("pay"), s: Y15a }],
  [SID.end]: [{ f: A("end"), s: N16a }],
  [SID.finale]: [{ f: A("finale"), s: N16b }],
};

// impact kicks (time, strength): the fall (archive, houses), the castle
const KICKS: [number, number][] = [[CT + 0.35, 1.5], [CT + 1.2, 0.8], [CT + 1.6, 0.6], [W(124) + 0.12, 0.6]];
export const kickAt = (t: number) => {
  let a = 0;
  for (const [t0, g] of KICKS) {
    const n = Math.floor((t - t0) * FPS + 1e-6);
    if (n >= 0 && n < 7) a += g * (n % 2 ? -1 : 1) * (1 - n / 7) ** 1.5;
  }
  return a;
};
export const camAt = (id: number, f: number): Cam => {
  const c = run(CAMS[id], f), set = SHOTS[id - 1].set, a = set === "fall" || set === "sand" ? kickAt(T(f)) : 0;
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

// ---------------- lens ----------------
export type Dof = { f: number; dur?: number; cInf: number; focus?: (f: number) => V3 };
export const DOF: Dof[] = [
  { f: 0, cInf: 0 },
  { f: A("est"), cInf: 0 },
  { f: F(18) - 3, cInf: 8, focus: () => add(INT, [0.2, 1.5, -1.5]) }, // the archivist in the stacks
  { f: A("pit"), cInf: 0 },
  { f: A("section"), cInf: 0 },
  { f: A("warn"), cInf: 8, focus: () => [-3.2, 1.6, 5.4] }, // the worker shouting
  { f: F(82) - 3, cInf: 10, focus: () => [6.5, 1.5, 6.4] },
  { f: A("fall"), cInf: 13 }, // the clock
  { f: F(90) - 3, cInf: 0 },
  { f: A("mourn"), cInf: 0 },
  { f: F(104) - 3, cInf: 14, focus: () => [15.4, 0.4, -6.0] }, // candles
  { f: A("sand"), cInf: 12, focus: () => add(BEACH, [0, 0.3, 0]) },
  { f: A("ww2"), cInf: 15 },
  { f: A("site"), cInf: 0 },
  { f: A("dig"), cInf: 7, focus: () => [6, 2.5, 8] },
  { f: F(146) - 3, cInf: 6, focus: () => [-4.6, WATER_Y + 1, -0.6] },
  { f: A("freeze"), cInf: 10, focus: () => add(FREEZER, [3.6, 1.4, -0.6]) },
  { f: A("restore"), cInf: 12, focus: () => add(DESK, [0, 1.0, 0]) },
  { f: A("court"), cInf: 9, focus: () => [-11, 1.6, 0.5] },
  { f: A("pay"), cInf: 11, focus: () => [48.4, 1.6, -7.4] },
  { f: A("end"), cInf: 0 },
  { f: A("finale"), cInf: 12, focus: () => add(DESK, [0, 1.0, 0]) },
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
export const FOREGROUND: Fg[] = [];
