// Timeline of the molasses short ("The Sweetest Disaster"): every shot, camera key, kick and reaction is tied to a
// WORD of the voice-over (words.json, [{w, s, e}] in seconds), so a new voice only means a new words.json.
// Story physics: the tank bursts at TB (just before "splits"); the flood is a radial wave from the tank centre
// (front radius Rf(s), front height Hf(s), settling depth that thins with distance) and the elevated railway bends
// when the front reaches the street. Camera grammar as in the bridge short: smootherstep glides, creeping push-ins,
// hard cuts on big reframes, 7-frame flip kicks on impacts.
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
export const TOTAL = Math.round((VOICE_END + 2.2) * FPS);

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
export const easeOut = (u: number) => 1 - (1 - clamp01(u)) ** 4;

// ---------------- the place ----------------
export const TANK: V3 = [0, 0, -28]; // base centre
export const TANK_R = 13.7, TANK_H = 15.2; // 90 ft wide, 50 ft high
export const STREET_Z = 6; // Commercial Street: z in [-6, 6]; house fronts at z = 8
export const FRONT_Z = 8;
export const WHARF_Z = -50; // wharf edge, harbour water beyond
export const WATER_Y = -1.8;
export const EL_Y = 7.2; // underside of the elevated railway deck
export const SHED: V3 = [22, 0, -14]; // paving-department shed in the wave's path (r ~ 26 m)
export const FIREHOUSE: V3 = [-34, 0, -17];
export const CLOCK: V3 = [-34, 6.6, -11.45];
export const TABLE: V3 = [10, 0, -44];
export const SILL: V3 = [-20, 1.15, 7.75];

// ---------------- the burst and the flood (s = seconds after the burst) ----------------
export const TB = W(103) - 0.05; // the tank splits just before "splits"
/** radius of the wave front from the tank centre */
export const Rf = (s: number) => (s <= 0 ? 0 : TANK_R + 72 * (1 - Math.exp(-s / 6.5)));
/** height of the wave front (taller than a house at first, a knee-deep tide once it has spread) */
export const Hf = (s: number) => (s <= 0 ? 0 : 1.0 + 10 * Math.exp(-s / 4));
/** settled depth: about a metre near the tank, thinning to nothing ~70 m out (where the rescuers stand) */
export const settled = (r: number) => Math.max(0, 1.3 - r / 64);
export const floodH = (x: number, z: number, s: number) => {
  if (s <= 0) return 0;
  const r = Math.hypot(x - TANK[0], z - TANK[2]), R = Rf(s), H = Hf(s);
  const base = settled(r) * smooth(s / 1.2);
  let h: number;
  if (r <= R) h = base + (H - base) * Math.exp(-(((R - r) / 7) ** 2));
  else h = H * Math.exp(-(((r - R) / 2.0) ** 2));
  // a rolled lip just behind the front edge
  h += 0.14 * H * Math.exp(-(((R - r - 1.0) / 1.1) ** 2)) * (1 - smooth(s / 9));
  if (r < TANK_R + 1) h = Math.max(h, TANK_H * (1 - smooth(s / 2.6)) * (r < TANK_R ? 1 : 0.5));
  return h * smooth((z - WHARF_Z) / 1.5);
};
/** front position along the street centre (z = 0) */
export const streetFront = (s: number) => Math.sqrt(Math.max(0, Rf(s) ** 2 - (TANK[2]) ** 2));
/** how far the elevated railway has bent (the front reaches it ~0.8 s after the burst) */
export const elBend = (s: number) => smooth((s - 1.0) / 0.8);
/** shed knocked off its footing when the front reaches it */
export const shedHit = (s: number) => smooth((s - 1.2) / 0.45);
/** fall of tank stave at angle th (0 = facing the street): 0 upright .. 1 flat on the ground */
export const staveFall = (th: number, s: number) => {
  if (s <= 0) return 0;
  const w = smooth((Math.cos(th) + 0.35) / 0.95);
  return Math.min(1, (s / 1.15) ** 2) * (0.12 + 0.88 * w);
};

// ---------------- shots ----------------
export type Light = "day" | "golden";
export type TankMode = "build" | "leak" | "brown" | "burst" | "wreck" | "gone";
export type Flood = "none" | "live" | "stain";
export type Scene = "hook" | "est" | "build" | "paint" | "cold" | "mild" | "groan" | "burst" | "run" | "shed" | "el" | "frost" | "stuck"
  | "memorial" | "company" | "court" | "stamp" | "summer";
export type ShotDef = {
  id: number; a: number; b: number; light: Light; set: Scene; tau: (t: number) => number;
  tank: TankMode; flood: Flood; winter: boolean;
};
/** shot cut points: the cut lands 3 frames before its word */
const cutAt = (i: number) => WF(i) - 3;
const CUTS: [Scene, number][] = [
  ["hook", 0], ["est", 18], ["build", 41], ["paint", 56], ["cold", 71], ["mild", 76], ["groan", 83], ["burst", 96], ["run", 105],
  ["shed", 113], ["el", 129], ["frost", 137], ["stuck", 155], ["memorial", 174], ["company", 177], ["court", 181], ["stamp", 186], ["summer", 200],
];
const real = (t: number) => t;
const TAU: Partial<Record<Scene, (t: number) => number>> = {
  hook: (t) => TB + 1.45 + 0.5 * t, // flash-forward in slow motion: the wave rolling down the street, still tall
  // slowed: the front reaches the shed (r = 26.1 m, s = 1.2) on "wall", then real speed
  shed: (t) => TB + (t < W(128) ? 0.15 + (t - W(113)) * (1.05 / (W(128) - W(113))) : 1.2 + (t - W(128))),
  el: (t) => TB + 1.0 + (t - W(130)) * 0.7, // the front reaches the el columns (s ~ 1.0) on "bent"
  frost: (t) => TB + 240 + t,
  stuck: (t) => TB + 420 + t,
  memorial: (t) => TB + 3000 + t,
  company: (t) => TB + 9e5 + t, court: (t) => TB + 9e5 + t,
};
const META: Record<Scene, { light: Light; tank: TankMode; flood: Flood; winter: boolean }> = {
  hook: { light: "day", tank: "burst", flood: "live", winter: true },
  est: { light: "day", tank: "brown", flood: "none", winter: true },
  build: { light: "golden", tank: "build", flood: "none", winter: false },
  paint: { light: "day", tank: "leak", flood: "none", winter: false },
  cold: { light: "day", tank: "brown", flood: "none", winter: true },
  mild: { light: "day", tank: "brown", flood: "none", winter: true },
  groan: { light: "day", tank: "brown", flood: "none", winter: true },
  burst: { light: "day", tank: "burst", flood: "live", winter: true },
  run: { light: "day", tank: "burst", flood: "live", winter: true },
  shed: { light: "day", tank: "burst", flood: "live", winter: true },
  el: { light: "day", tank: "burst", flood: "live", winter: true },
  frost: { light: "day", tank: "burst", flood: "live", winter: true },
  stuck: { light: "day", tank: "burst", flood: "live", winter: true },
  memorial: { light: "golden", tank: "wreck", flood: "live", winter: true },
  company: { light: "day", tank: "wreck", flood: "stain", winter: true },
  court: { light: "day", tank: "wreck", flood: "stain", winter: true },
  stamp: { light: "day", tank: "gone", flood: "none", winter: false },
  summer: { light: "golden", tank: "gone", flood: "none", winter: false },
};
export const SHOTS: ShotDef[] = CUTS.map(([set, wi], k) => ({
  id: k + 1, a: k === 0 ? 0 : cutAt(wi), b: k + 1 < CUTS.length ? cutAt(CUTS[k + 1][1]) : TOTAL,
  tau: TAU[set] ?? real, ...META[set], set,
}));
export const SID: Record<Scene, number> = Object.fromEntries(SHOTS.map((s) => [s.set, s.id])) as Record<Scene, number>;
/** crossfades (frames) at place/time changes: into the flashbacks, from cold to mild, out to the aftermath and the summer */
export const XFADE: Record<number, number> = { [SID.build]: 8, [SID.paint]: 8, [SID.cold]: 8, [SID.mild]: 10, [SID.groan]: 8, [SID.memorial]: 12, [SID.company]: 8, [SID.stamp]: 10, [SID.summer]: 12 };
export const FLASH_AT = SHOTS[1].a;

export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];
export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (const s of SHOTS) {
    const x = XFADE[s.id];
    if (x && f >= s.a - x / 2 && f < s.a + x / 2) return [{ id: s.id - 1, alpha: 1 }, { id: s.id, alpha: (f - (s.a - x / 2) + 1) / (x + 1) }];
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};
/** story seconds after the burst for shot id at film time t (negative = before) */
export const sAt = (id: number, t: number) => SHOTS[id - 1].tau(t) - TB;
/** tank paint: 0 bare steel .. 1 brown (the painter's shot switches on "brown") */
export const brownAt = (id: number, t: number) => {
  const m = SHOTS[id - 1].tank;
  return m === "build" ? 0 : m === "leak" ? (t >= W(70) - 0.08 ? 1 : 0) : 1;
};
/** groan wobble of the tank wall before the burst (0..1) */
export const groanAt = (t: number) => (t < W(84) - 0.1 || t >= TB ? 0 : 0.35 + 0.65 * smooth((t - W(84)) / (TB - W(84))));
/** rivets fly on "popping" and in a machine-gun burst on "machine-gun fire" */
export const RIVETS: number[] = [W(92), W(92) + 0.17, W(94), W(94) + 0.11, W(94) + 0.22, W(94) + 0.33, W(95), W(95) + 0.12, W(95) + 0.24];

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
const rolled = (s: (f: number) => Shot, roll: number) => (f: number): Shot => ({ ...s(f), roll });

// the runner of the hook and of "nobody could": runs along the street toward +x at 4.2 m/s
export const runnerX = (id: number, t: number) => (id === SID.run ? 29.5 + 3.6 * (t - W(105)) : 52 + 4.2 * t);
// a landmark for the hook's "taller than a house": a small brick house on the yard side
export const HOOK_HOUSE: V3 = [36, 0, -11]; // r = 39.8 m: the front reaches it at s ~ 3.4, during the "taller than a house" framing

const F = WF;
// shot 1 (hook): low in the street ahead of the wave; closer and lower on "taller than a house"; then riding just ahead of
// the front on "thirty-five miles an hour" (the lens backs away as fast as the wave comes)
const H1a = (f: number) => dolly([88, 1.5, 2.5], [40, 3.2, -2], pushK(f, 0, 0.0025), { fov: 44 });
const H1b = (f: number) => dolly([68, 1.0, 3.8], [36, 3.6, -6], pushK(f, F(6) - 3, 0.002, 0.006, 30), { fov: 46, roll: -0.04 });
const H1c = (f: number) => { const x = streetFront(sAt(SID.hook, T(f))) + 14; return { pos: [x, 3.0, 4.6] as V3, look: [x - 14, 3.4, -0.5] as V3, fov: 46, roll: 0.035 }; };
// shot 2 (establishing): aerial from the harbour with the North End behind; then down at the tank's foot for the scale
const E2a = (f: number) => zoom([-58, 42, -112], [4, 5, -18], 42, pushK(f, SHOTS[1].a, 0.0018));
const E2b = (f: number) => dolly([17, 1.5, -3.5], [2, 8.5, -24], pushK(f, F(30) - 3, 0.002, 0.006, 32), { fov: 52 });
// shot 3 (1915 flashback, golden): the riveters on the scaffold and the foreman hurrying them; then the bucket test
const B3a = (f: number) => dolly([9.5, 1.9, -2.5], [2, 4.6, -14], pushK(f, SHOTS[2].a, 0.0022), { fov: 46 });
const B3b = (f: number) => dolly([-0.6, 1.4, -8.4], [-3.2, 0.95, -13.4], pushK(f, F(47) - 3, 0.0025, 0.006, 30), { fov: 40, roll: 0.035 });
// shot 4 (leaks and the paint job): the weeping seam close up, the painter on his ladder, then the whole tank brown
const P4a = (f: number) => dolly([3.4, 2.0, -8.2], [0.6, 2.7, -14.1], pushK(f, SHOTS[3].a, 0.0025), { fov: 38 });
const P4b = (f: number) => dolly([3.2, 2.8, -5.6], [-2.6, 3.5, -14.0], pushK(f, F(65) - 3, 0.002), { fov: 42, roll: -0.03 });
const P4c = (f: number) => dolly([27, 2.2, 1.5], [0, 7.0, -26], pushK(f, F(69) - 3, 0.0015, 0.006, 30), { fov: 44 });
// shots 5-6 (yesterday freezing, today mild): the same sidewalk corner, so the crossfade reads as the next day
const C5 = (f0: number) => (f: number) => dolly([3.6, 1.55, -1.2], [8.6, 1.55, 7.4], pushK(f, f0, 0.002), { fov: 40 });
// shot 7 (groan + rivets): the seam facing the street, closer on "rivets"; machine-gun kicks
const G7a = (f: number) => dolly([5.5, 2.4, -3.2], [0.2, 4.4, -14.2], pushK(f, SHOTS[SID.groan - 1].a, 0.0025), { fov: 40 });
const G7b = (f: number) => dolly([2.0, 3.4, -8.9], [0.2, 3.9, -14.2], pushK(f, F(90) - 3, 0.0018, 0.006, 30), { fov: 38, roll: 0.04 });
// shot 8 (twenty to one: the firehouse clock, then the tank splits seen from the street)
const K8a = (f: number) => dolly([-32.6, 5.7, -6.2], [-34, 6.5, CLOCK[2]], pushK(f, SHOTS[SID.burst - 1].a, 0.003), { fov: 30 });
const K8b = (f: number) => dolly([31, 2.0, 3.6], [0, 7.5, -25], pushK(f, F(100) - 3, 0.002, 0.005, 30), { fov: 46 });
// shot 9 (you'd think anyone could outrun syrup): the runner coming at the lens, the wave behind him
const R9a = (f: number) => dolly([55, 3.0, 3.2], [30, 2.8, -0.4], pushK(f, SHOTS[SID.run - 1].a, 0.002), { fov: 44 });
// shot 10 (heavy as a wall): the shed in the wave's path, slowed down; kick on "wall"
const S10a = (f: number) => dolly([41, 2.5, -1.5], [21, 2.2, -15], pushK(f, SHOTS[SID.shed - 1].a, 0.0022, 0.005, 30), { fov: 40 });
// shot 11 (the elevated railway bends): under the el looking up along it
const L11a = (f: number) => dolly([19, 4.2, 7.2], [3, 6.2, -2], pushK(f, SHOTS[SID.el - 1].a, 0.0025), { fov: 46, roll: -0.03 });
// shot 12 (the January air; honey in the fridge): the flooded street from a first-floor height, then the jar on a sill
const F12a = (f: number) => dolly([40, 6.0, 4.2], [12, 0.4, -6], pushK(f, SHOTS[SID.frost - 1].a, 0.0018), { fov: 44 });
const F12b = (f: number) => dolly([SILL[0] + 0.75, SILL[1] + 0.42, SILL[2] - 1.45], [SILL[0], SILL[1] + 0.2, SILL[2]], pushK(f, F(144) - 3, 0.002, 0.005, 30), { fov: 30 });
// shot 13 (stuck; rescuers can't get in)
const T13a = (f: number) => dolly([24, 1.9, 0.4], [12, 0.95, -2.2], pushK(f, SHOTS[SID.stuck - 1].a, 0.002), { fov: 42 });
const T13b = (f: number) => dolly([74, 1.6, 4.2], [61, 0.75, -0.6], pushK(f, F(169) - 3, 0.002), { fov: 42, roll: 0.03 });
// shot 14 (twenty-one people died): a quiet high wide over the street at the end of the day
const M14a = (f: number) => zoom([12, 13, 34], [-2, 1, -34], 44, pushK(f, SHOTS[SID.memorial - 1].a, 0.0012));
// shots 15-16 (blame): the company man points away from the tank; the judge points at it
const Y15a = (f: number) => dolly([-27, 1.7, -9.2], [-20.5, 2.2, -18.4], pushK(f, SHOTS[SID.company - 1].a, 0.0022), { fov: 40 });
const J16a = (f: number) => dolly([-15.8, 1.65, -7.6], [-9.6, 2.4, -17.4], pushK(f, SHOTS[SID.court - 1].a, 0.0022, 0.005, 30), { fov: 40, roll: 0.03 });
// shot 17 (sign and stamp): the engineer at his drafting table on the wharf; closer on "stamp"
const N17a = (f: number) => dolly([TABLE[0] + 0.4, 1.8, TABLE[2] + 3.8], [TABLE[0], 1.25, TABLE[2] - 0.2], pushK(f, SHOTS[SID.stamp - 1].a, 0.0022), { fov: 38 });
const N17b = (f: number) => dolly([TABLE[0] + 1.0, 1.7, TABLE[2] + 2.6], [TABLE[0] + 0.1, 1.2, TABLE[2] - 0.3], pushK(f, F(193) - 3, 0.002, 0.006, 26), { fov: 36, roll: -0.03 });
// shot 18 (summer, still smelling sweet): the sidewalk in July light, then a crane up over the rooftops to the harbour
const U18a = (f: number) => dolly([30, 1.7, 2.8], [17, 1.6, 7.4], pushK(f, SHOTS[SID.summer - 1].a, 0.0022), { fov: 42 });
const CRANE: V3[] = [[46, 14, -4], [44, 34, -16], [0, 3, 0]];
const U18b = (f: number): Shot => {
  const f0 = F(207) - 3, a = U18a(f0), s = glide((f - f0) / Math.max(30, TOTAL - f0 - 6)), r = 1 - s, [C, B, L] = CRANE;
  return { pos: [0, 1, 2].map((i) => r * r * a.pos[i] + 2 * s * r * C[i] + s * s * B[i]) as V3,
    look: [0, 1, 2].map((i) => a.look[i] + (L[i] - a.look[i]) * s) as V3, fov: (a.fov ?? 42) + (46 - (a.fov ?? 42)) * s, roll: 0 };
};

const CAMS: Record<number, Key[]> = {
  [SID.hook]: [{ f: 0, s: H1a }, { f: F(6) - 3, cut: true, s: H1b }, { f: F(12) - 3, cut: true, s: H1c }],
  [SID.est]: [{ f: SHOTS[1].a, s: E2a }, { f: F(30) - 3, cut: true, s: E2b }],
  [SID.build]: [{ f: SHOTS[2].a, s: B3a }, { f: F(47) - 3, cut: true, s: B3b }],
  [SID.paint]: [{ f: SHOTS[3].a, s: P4a }, { f: F(65) - 3, cut: true, s: P4b }, { f: F(69) - 3, cut: true, s: P4c }],
  [SID.cold]: [{ f: SHOTS[SID.cold - 1].a, s: C5(SHOTS[SID.cold - 1].a) }],
  [SID.mild]: [{ f: SHOTS[SID.cold - 1].a, s: C5(SHOTS[SID.cold - 1].a) }],
  [SID.groan]: [{ f: SHOTS[SID.groan - 1].a, s: G7a }, { f: F(90) - 3, cut: true, s: G7b }],
  [SID.burst]: [{ f: SHOTS[SID.burst - 1].a, s: K8a }, { f: F(100) - 3, cut: true, s: K8b }],
  [SID.run]: [{ f: SHOTS[SID.run - 1].a, s: R9a }, { f: F(111) - 3, dur: 20, s: rolled(R9a, 0.04) }],
  [SID.shed]: [{ f: SHOTS[SID.shed - 1].a, s: S10a }],
  [SID.el]: [{ f: SHOTS[SID.el - 1].a, s: L11a }],
  [SID.frost]: [{ f: SHOTS[SID.frost - 1].a, s: F12a }, { f: F(144) - 3, cut: true, s: F12b }],
  [SID.stuck]: [{ f: SHOTS[SID.stuck - 1].a, s: T13a }, { f: F(169) - 3, cut: true, s: T13b }],
  [SID.memorial]: [{ f: SHOTS[SID.memorial - 1].a, s: M14a }],
  [SID.company]: [{ f: SHOTS[SID.company - 1].a, s: Y15a }],
  [SID.court]: [{ f: SHOTS[SID.court - 1].a, s: J16a }],
  [SID.stamp]: [{ f: SHOTS[SID.stamp - 1].a, s: N17a }, { f: F(193) - 3, cut: true, s: N17b }],
  [SID.summer]: [{ f: SHOTS[SID.summer - 1].a, s: U18a }, { f: F(207) - 3, cut: true, s: U18b }],
};

// impact kicks (time, strength): the burst, the rivets, the wave hitting the shed, the stamp
const KICKS: [number, number][] = [
  [TB, 1.6], ...RIVETS.map((r) => [r, 0.45] as [number, number]), [W(128) - 0.03, 1.2], [W(130), 0.6], [W(193), 0.5],
];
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

// ---------------- lens ----------------
export type Dof = { f: number; dur?: number; cInf: number; focus?: (f: number) => V3 };
export const DOF: Dof[] = [
  { f: 0, cInf: 0 }, // hook: the wave and the street stay readable
  { f: SHOTS[1].a, cInf: 0 }, // aerial
  { f: F(30) - 3, cInf: 10, focus: () => [11.1, 1.6, -11.6] }, // the workers at the tank's foot
  { f: SHOTS[2].a, cInf: 8, focus: () => [5.2, 1.6, -8.8] }, // foreman in front of the scaffold
  { f: F(47) - 3, cInf: 13, focus: () => [-3.2, 1.2, -12.9] }, // the bucket
  { f: SHOTS[3].a, cInf: 12 }, // the weeping seam (focus = look)
  { f: F(65) - 3, cInf: 9, focus: () => [-2.4, 4.6, -13.6] }, // painter on the ladder
  { f: F(69) - 3, cInf: 0 }, // whole brown tank
  { f: SHOTS[SID.cold - 1].a, cInf: 12, focus: () => [8.2, 1.6, 6.9] }, // the shivering neighbour (and the next day)
  { f: SHOTS[SID.groan - 1].a, cInf: 14 }, // seam close-ups
  { f: SHOTS[SID.burst - 1].a, cInf: 13 }, // clock
  { f: F(100) - 3, cInf: 0 }, // the burst wide
  { f: SHOTS[SID.run - 1].a, cInf: 8, focus: () => [runnerX(SID.run, W(108)), 1.6, 0.2] },
  { f: SHOTS[SID.shed - 1].a, cInf: 0 }, // shed + el wides
  { f: SHOTS[SID.frost - 1].a, cInf: 0 },
  { f: F(144) - 3, cInf: 15 }, // honey jar
  { f: SHOTS[SID.stuck - 1].a, cInf: 10, focus: () => [13, 1.5, -0.6] },
  { f: F(169) - 3, cInf: 10, focus: () => [61.5, 1.5, -0.4] },
  { f: SHOTS[SID.memorial - 1].a, cInf: 0 },
  { f: SHOTS[SID.company - 1].a, cInf: 12, focus: () => [-21.2, 1.6, -17.2] },
  { f: SHOTS[SID.court - 1].a, cInf: 12, focus: () => [-10.6, 1.6, -15.2] },
  { f: SHOTS[SID.stamp - 1].a, cInf: 12, focus: () => [TABLE[0], 1.3, TABLE[2] - 0.7] },
  { f: F(193) - 3, cInf: 12, focus: () => [TABLE[0], 1.2, TABLE[2] - 0.5] },
  { f: SHOTS[SID.summer - 1].a, cInf: 9, focus: () => [17.5, 1.6, 6.8] },
  { f: F(207) - 3, dur: 30, cInf: 0 },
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
  // the summer sidewalk: a planter bush in the bottom-left corner
  { a: SHOTS[SID.summer - 1].a, b: F(207) - 3, kit: "plant_bushDetailed", pos: [26.4, 0, 4.6], s: 1.0, yaw: 0.4 },
  // the engineer's wharf: a cart at the frame edge
  { a: SHOTS[SID.stamp - 1].a, b: F(193) - 3, kit: "cart", pos: [TABLE[0] + 2.2, 0, TABLE[2] + 2.1], s: 0.9, yaw: 0.8 },
];
