// Timeline of the Lengede short ("The Air Under Lengede"): every shot, camera key, kick and reaction is tied to a WORD
// of the voice-over (words.json, [{w, s, e}] in seconds), so a new voice only means a new words.json.
// The world is a diorama cut open along the plane z = 0: in "section" camera keys the ground in front of the cut is
// hidden and the earth shows its strata with the mine galleries as recesses behind the cut; in surface keys the ground
// runs on toward the lens. Story physics: the settling pond breaks at TBR (on "gives"), its water falls down a crack
// into the main level and rises (level(tf)) until the trapped air in the old, higher gallery stops it.
import WORDS from "./words.json";

export const FPS = 30;
export type V3 = [number, number, number];
export const D0 = 0; // ground level

type Word = { w: string; s: number; e: number };
const WD = WORDS as Word[];
/** onset of word i in seconds, and its frame */
export const W = (i: number) => WD[Math.max(0, Math.min(i, WD.length - 1))].s;
export const WE = (i: number) => WD[Math.max(0, Math.min(i, WD.length - 1))].e;
export const WF = (i: number) => Math.round(W(i) * FPS);
export const VOICE_END = WD[WD.length - 1].e;
export const TOTAL = Math.round((VOICE_END + 2.3) * FPS);

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
export const easeOut = (u: number) => 1 - (1 - clamp01(u)) ** 4;

// ---------------- the place (metres; the cut plane is z = 0, the earth is at z < 0) ----------------
export const SEC_D = 4; // gallery depth behind the cut
export const SHAFT_X = 10, SHAFT_W = 5, MAIN_Y = -70, MAIN_H = 4; // Mathilde shaft and the main haulage level
export const HEADFRAME: V3 = [SHAFT_X, 0, -SEC_D / 2];
export const POND = { x0: -56, x1: -28, z0: -32, y0: -4, top: -0.5, bank: 1.4 };
export const CRACK = { x0: -43.4, x1: -40.6 }; // from the pond floor down to the main level roof
/** the old, worked-out gallery ("Alter Mann"): steps rising to the right from the main level */
export const OLD_X0 = 34, OLD_STEP = 3, OLD_RISE = 1.2, OLD_N = 10;
export const oldFloor = (k: number) => MAIN_Y + k * OLD_RISE;
export const WL_END = -61.2; // where the rising water stops: the trapped air holds it below the two top steps
export const BORE_X = 62.6; // the exploratory borehole (Bohrloch) into the top step
export const RESCUE_X = 59.5, RESCUE_R = 0.34; // the wider rescue shaft into the step below it
export const POCKET_ROOF = oldFloor(OLD_N - 1) + MAIN_H; // -55.2
export const RESCUE_ROOF = oldFloor(OLD_N - 2) + MAIN_H; // -56.4
export const RIG: V3 = [RESCUE_X, 0, -0.45];
export const BORE_RIG: V3 = [BORE_X, 0, -0.45];
export const TUB: V3 = [300, 0, 0]; // the bathroom insert (its own little cutaway room)
export const CHILE: V3 = [-400, 0, -10];
export const LAMPS_Z = 5; // the row of 29 lamps in front of the headframe

/** section openings (x0, x1, y0, y1) as seen on the cut face; the crack and the two boreholes open during the story */
export type Rect = [number, number, number, number];
export const OPENINGS: Rect[] = [
  [POND.x0, POND.x1, POND.y0, 0],
  [-62, SHAFT_X - SHAFT_W / 2, MAIN_Y, MAIN_Y + MAIN_H],
  [SHAFT_X - SHAFT_W / 2, SHAFT_X + SHAFT_W / 2, MAIN_Y, 0],
  [SHAFT_X + SHAFT_W / 2, OLD_X0, MAIN_Y, MAIN_Y + MAIN_H],
  ...Array.from({ length: OLD_N }, (_, k) => [OLD_X0 + k * OLD_STEP, OLD_X0 + (k + 1) * OLD_STEP, oldFloor(k), oldFloor(k) + MAIN_H] as Rect),
];
export const CRACK_RECT: Rect = [CRACK.x0, CRACK.x1, MAIN_Y + MAIN_H, POND.y0];
export const BORE_RECT: Rect = [BORE_X - 0.16, BORE_X + 0.16, POCKET_ROOF, 0];
export const RESCUE_RECT: Rect = [RESCUE_X - RESCUE_R, RESCUE_X + RESCUE_R, RESCUE_ROOF, 0];

// ---------------- shots ----------------
export type Light = "day" | "golden" | "night";
export type Scene = "hook" | "est" | "brk" | "pour" | "men" | "old" | "why" | "tub" | "pocket" | "wait" | "insist" | "drill" | "tea"
  | "bomb" | "ride" | "crowd" | "lamps" | "chile";
export type ShotDef = { id: number; a: number; b: number; light: Light; set: Scene; tf: (t: number) => number };
/** shot cut points: the cut lands 3 frames before its word */
const cutAt = (i: number) => WF(i) - 3;
const CUTS: [Scene, number][] = [
  ["hook", 0], ["est", 19], ["brk", 34], ["pour", 43], ["men", 56], ["old", 66], ["why", 79], ["tub", 86], ["pocket", 97],
  ["wait", 105], ["insist", 116], ["drill", 123], ["tea", 131], ["bomb", 138], ["ride", 151], ["crowd", 161], ["lamps", 170], ["chile", 175],
];
// the pond breaks just before "gives"
export const TBR = W(41) - 0.08;
/** flood clock tf (seconds after the break, story time) per shot: slowed or frozen where the picture needs it */
const TF: Partial<Record<Scene, (t: number) => number>> = {
  hook: () => 999, est: () => -99, brk: (t) => t - TBR, pour: (t) => t - TBR,
  men: (t) => 2.4 + 0.4 * (t - W(56)),
  old: (t) => 7 + 1.15 * (t - W(66)),
  why: (t) => 13 + 1.5 * (t - W(79)),
};
const LIGHT: Record<Scene, Light> = {
  hook: "golden", est: "day", brk: "night", pour: "night", men: "night", old: "night", why: "night", tub: "day", pocket: "night",
  wait: "day", insist: "day", drill: "day", tea: "day", bomb: "day", ride: "golden", crowd: "golden", lamps: "golden", chile: "day",
};
export const SHOTS: ShotDef[] = CUTS.map(([set, wi], k) => ({
  id: k + 1, a: k === 0 ? 0 : cutAt(wi), b: k + 1 < CUTS.length ? cutAt(CUTS[k + 1][1]) : TOTAL,
  tf: TF[set] ?? (() => 999), light: LIGHT[set], set,
}));
export const SID: Record<Scene, number> = Object.fromEntries(SHOTS.map((s) => [s.set, s.id])) as Record<Scene, number>;
/** crossfades (frames) at place/time changes */
export const XFADE: Record<number, number> = {
  [SID.brk]: 10, [SID.tub]: 8, [SID.pocket]: 8, [SID.wait]: 12, [SID.ride]: 10, [SID.lamps]: 12, [SID.chile]: 14,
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

// ---------------- the flood ----------------
/** pond surface: full until the break, then it drains */
export const pondLevel = (tf: number) => (tf <= 0 ? POND.top : POND.top + (POND.y0 + 0.3 - POND.top) * smooth(tf / 7));
/** pond floor sag before it gives way (0..1) and the falling column in the crack (bottom y of the water) */
export const crackOpen = (tf: number) => tf > 0;
export const fallBottom = (tf: number) => (tf <= 0 ? POND.y0 : Math.max(MAIN_Y, POND.y0 - 0.5 * 9.8 * (tf * 1.25) ** 2));
/** the water front along the main level (both ways from the crack foot) */
export const frontL = (tf: number) => Math.max(-62, (CRACK.x0 + CRACK.x1) / 2 - Math.max(0, tf - 1.05) * 13);
export const frontR = (tf: number) => Math.min(OLD_X0 + OLD_N * OLD_STEP, (CRACK.x0 + CRACK.x1) / 2 + Math.max(0, tf - 1.05) * 13);
/** water level in the galleries: rises from the main level floor and stops at WL_END (the air pocket holds it) */
export const level = (tf: number) => (tf <= 1.05 ? MAIN_Y : MAIN_Y + 0.35 * smooth((tf - 1.05) / 0.6) + (WL_END - MAIN_Y - 0.35) * smooth((tf - 1.6) / 16));
/** the borehole drill: depth of the bit; it breaks into the top step on "breaks" */
export const TBREAK = W(125) - 0.05;
export const drillY = (t: number) => (t < W(123) - 0.2 ? POCKET_ROOF + 6 : Math.min(POCKET_ROOF - 0.5, POCKET_ROOF + 2.2 - 2.7 * smooth((t - (W(123) - 0.2)) / (TBREAK - W(123) + 0.25))));
export const TKNOCK = W(129) - 0.04;
/** the capsule: lowered on "comes" (bomb shot), and riding up (ride / crowd / hook) */
export const capsuleY = (id: number, t: number) => {
  if (id === SID.bomb) return 2.6 - 1.4 * smooth((t - W(141)) / 3.5);
  if (id === SID.hook) return -2.6 + 3.3 * smooth(t / 4.2);
  if (id === SID.ride) return -22 + 2.2 * (t - W(151)); // section: rising past the strata, the lens rides with it
  if (id === SID.crowd) return 0.7;
  return 0.7;
};

// ---------------- camera ----------------
export type Cam = { pos: V3; look: V3; fov: number; roll: number };
type Shot = Partial<Cam> & { pos: V3; look: V3 };
/** sec: the key is a section view (ground in front of the cut hidden) */
type Key = { f: number; dur?: number; cut?: boolean; sec?: boolean; s: (f: number) => Shot };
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
const A = (s: Scene) => SHOTS[SID[s] - 1].a;
const F = WF;

/** where the walking miners are (men shot): along the main level toward the shaft */
export const menX = (k: number, t: number) => 3.5 - 1.2 * k + 1.6 * (t - W(56));
/** the climbers in the old gallery: progress along the steps (x) */
export const climbX = (k: number, t: number) => Math.min(63.4 - k * 0.8, 50 - 0.8 * k + 2.4 * (t - W(66)));
/** floor height at x in the old gallery / main level */
export const floorAt = (x: number) => {
  if (x < OLD_X0) return MAIN_Y;
  const k = Math.min(OLD_N - 1, Math.floor((x - OLD_X0) / OLD_STEP));
  return oldFloor(k);
};
/** a walker's feet: up each riser over the last 0.7 m before it */
export const stepY = (x: number) => {
  const k = Math.floor((x - OLD_X0) / OLD_STEP), into = x - OLD_X0 - k * OLD_STEP;
  if (x < OLD_X0) return MAIN_Y;
  if (k >= OLD_N - 1 || into < OLD_STEP - 0.7) return floorAt(x);
  return floorAt(x) + OLD_RISE * smooth((into - (OLD_STEP - 0.7)) / 0.7);
};
/** the cage in the Mathilde shaft (men shot) */
export const cageY = (t: number) => MAIN_Y + Math.max(0, t - (W(63) - 0.6)) * 5.5;

// shot 1 (hook, golden): the rescue rig among the crowd, the capsule rising; then the section: the capsule squeezing
// up its narrow shaft past the rock
const H1a = (f: number) => dolly([RIG[0] + 7.5, 2.2, 10.5], [RIG[0] - 0.8, 1.4, -3.0], pushK(f, 0, 0.0022), { fov: 40 });
const H1b = (f: number) => { const y = -11.5 + 0.55 * (T(f) - W(11)); return dolly([RESCUE_X + 0.15, y + 0.15, 4.4], [RESCUE_X, y, -0.3], pushK(f, F(11) - 3, 0.002, 0.005, 30), { fov: 32, roll: 0.03 }); };
// shot 2 (establishing, day): aerial over the fields to the headframe and the pond; then down to the pond, the cut opens
const E2a = (f: number) => zoom([95, 46, 78], [-8, 0, -22], 42, pushK(f, A("est"), 0.0018));
const E2b = (f: number) => dolly([-30, 16, 34], [-42, -6, -8], pushK(f, F(27) - 3, 0.0018, 0.005, 30), { fov: 44 });
// shot 3 (the break, night): the same section framing; kick on "gives"
const B3a = (f: number) => dolly([-33, 2.5, 24], [-42, -7, -6], pushK(f, A("brk"), 0.0022, 0.006, 30), { fov: 44 });
// shot 4 (pour): the lens sinks with the falling water to the main level, then watches it spread
const P4a = (f: number) => dolly([-40, -8, 30], [-42, -14, -2], pushK(f, A("pour"), 0.0015), { fov: 46 });
const P4b = (f: number) => dolly([-32, -60, 36], [-32, -66.5, -2], pushK(f, F(48) - 3, 0.0015, 0.004, 30), { fov: 46 });
// shot 5 (129 men; 79 get out): the main level by the shaft; tilt up with the cage
const M5a = (f: number) => dolly([4.5, -64, 16], [4.5, -67.2, -1.5], pushK(f, A("men"), 0.002), { fov: 42 });
const M5b = (f: number) => { const y = Math.max(-66, cageY(T(f)) + 2.5); return dolly([9, y + 2, 26], [9, y, -1.5], pushK(f, F(63) - 3, 0.0015), { fov: 42 }); };
// shot 6 (the Old Man): pan along the steps with the climbers
const O6a = (f: number) => { const x = 47 + 11 * smooth((T(f) - W(66)) / (W(79) - W(66))); return dolly([x + 2, -59, 22], [x, -63.5, -1.5], pushK(f, A("old"), 0.0015), { fov: 42 }); };
// shot 7 (why doesn't the water fill those too?): the top steps, the water rising to them and stopping
const Y7a = (f: number) => dolly([57.6, -58.4, 17], [57.6, -60.8, -1.5], pushK(f, A("why"), 0.0022, 0.004, 30), { fov: 40 });
// shot 8 (the bathtub): side-on to the cut tub, the glass pushed down; closer on "the water rises"
const U8a = (f: number) => dolly([TUB[0] + 0.25, 0.62, 1.55], [TUB[0], 0.34, -0.25], pushK(f, A("tub"), 0.0022), { fov: 34 });
const U8b = (f: number) => dolly([TUB[0] - 0.1, 0.44, 0.95], [TUB[0], 0.36, -0.2], pushK(f, F(94) - 3, 0.002, 0.005, 26), { fov: 30, roll: -0.03 });
// shot 9 (the pocket): the eleven in the air, the water held below them
const K9a = (f: number) => dolly([60.0, -56.9, 12], [60.0, -58.6, -1.6], pushK(f, A("pocket"), 0.0025, 0.005, 30), { fov: 40 });
// shot 10 (ten days later, day): the officials' table by the headframe, families behind the rope
const Q10a = (f: number) => dolly([27, 1.7, 3.5], [18, 1.4, -8.5], pushK(f, A("wait"), 0.0022), { fov: 40 });
// shot 11 (miners insist): the miners and the mine manager at the drill rig
const I11a = (f: number) => dolly([62.6, 1.7, -2.6], [59.8, 1.4, -8.0], pushK(f, A("insist"), 0.0024, 0.005, 30), { fov: 40, roll: 0.03 });
// shot 12 (the drill breaks through; someone knocks back): section at the top step; closer on "knocks"
const D12a = (f: number) => dolly([61.3, -55.0, 11], [61.3, -57.4, -1.6], pushK(f, A("drill"), 0.0022), { fov: 40 });
const D12b = (f: number) => dolly([63.4, -56.0, 5.2], [62.6, -56.9, -1.4], pushK(f, F(128) - 3, 0.002, 0.006, 26), { fov: 38, roll: 0.035 });
// shot 13 (tea down the pipe): close on the borehole casing at the rig
const T13a = (f: number) => dolly([BORE_X + 2.2, 1.55, 2.6], [BORE_X + 0.35, 0.95, -0.6], pushK(f, A("tea"), 0.0025, 0.005, 30), { fov: 40 });
// shot 14 (the Dahlbusch bomb): the capsule hanging under the rig, a rescuer beside it; closer on "a steel capsule"
const C14a = (f: number) => dolly([RIG[0] + 5.6, 2.3, 7.4], [RIG[0], 2.7, -0.6], pushK(f, A("bomb"), 0.002), { fov: 42 });
const C14b = (f: number) => dolly([RIG[0] + 1.3, 1.7, 2.2], [RIG[0], 1.7, -0.5], pushK(f, F(145) - 3, 0.002, 0.005, 30), { fov: 38, roll: -0.03 });
// shot 15 (7 November: riding up): section, the lens rides up with the capsule
const R15a = (f: number) => { const y = capsuleY(SID.ride, T(f)) + 1.25; return dolly([RESCUE_X + 0.5, y + 0.4, 6.5], [RESCUE_X, y, -0.3], pushK(f, A("ride"), 0.0018), { fov: 38 }); };
// shot 16 (one by one, in front of reporters): the rig in the floodlit crowd; pull back and up on "four hundred reporters"
const G16a = (f: number) => dolly([RIG[0] + 4.5, 1.7, 6.8], [RIG[0] - 0.2, 1.5, -2.6], pushK(f, A("crowd"), 0.002), { fov: 42 });
const G16b = (f: number) => dolly([RIG[0] + 9, 6.5, 17], [RIG[0] - 1, 1.2, -5], pushK(f, F(167) - 3, 0.0012), { fov: 44 });
// shot 17 (29 never came home): 29 lamps in a row before the headframe at dusk
const L17a = (f: number) => dolly([SHAFT_X + 1.1, 0.75, LAMPS_Z + 19.5], [SHAFT_X - 0.2, 5.5, -2], pushK(f, A("lamps"), 0.0016), { fov: 44 });
// shot 18 (Chile 2010): the capsule rising at the rig in the desert; crane up on "built on the same idea"
const X18a = (f: number) => dolly([CHILE[0] + 5.5, 1.7, CHILE[2] + 7.5], [CHILE[0], 2.0, CHILE[2]], pushK(f, A("chile"), 0.002), { fov: 42 });
const CRANE: V3[] = [[CHILE[0] + 12, 9, CHILE[2] + 20], [CHILE[0] + 16, 26, CHILE[2] + 40], [CHILE[0], 3, CHILE[2]]];
const X18b = (f: number): Shot => {
  const f0 = F(185) - 3, a = X18a(f0), s = glide((f - f0) / Math.max(30, TOTAL - f0 - 6)), r = 1 - s, [C, B, L] = CRANE;
  return { pos: [0, 1, 2].map((i) => r * r * a.pos[i] + 2 * s * r * C[i] + s * s * B[i]) as V3,
    look: [0, 1, 2].map((i) => a.look[i] + (L[i] - a.look[i]) * s) as V3, fov: (a.fov ?? 42) + (46 - (a.fov ?? 42)) * s, roll: 0 };
};

const CAMS: Record<number, Key[]> = {
  [SID.hook]: [{ f: 0, s: H1a }, { f: F(11) - 3, cut: true, sec: true, s: H1b }],
  [SID.est]: [{ f: A("est"), s: E2a }, { f: F(27) - 3, cut: true, sec: true, s: E2b }],
  [SID.brk]: [{ f: A("brk"), sec: true, s: B3a }],
  [SID.pour]: [{ f: A("pour"), sec: true, s: P4a }, { f: F(48) - 3, dur: 40, sec: true, s: P4b }],
  [SID.men]: [{ f: A("men"), sec: true, s: M5a }, { f: F(63) - 3, dur: 30, sec: true, s: M5b }],
  [SID.old]: [{ f: A("old"), sec: true, s: O6a }],
  [SID.why]: [{ f: A("why"), sec: true, s: Y7a }],
  [SID.tub]: [{ f: A("tub"), s: U8a }, { f: F(94) - 3, cut: true, s: U8b }],
  [SID.pocket]: [{ f: A("pocket"), sec: true, s: K9a }],
  [SID.wait]: [{ f: A("wait"), s: Q10a }],
  [SID.insist]: [{ f: A("insist"), s: I11a }],
  [SID.drill]: [{ f: A("drill"), sec: true, s: D12a }, { f: F(128) - 3, cut: true, sec: true, s: D12b }],
  [SID.tea]: [{ f: A("tea"), s: T13a }],
  [SID.bomb]: [{ f: A("bomb"), s: C14a }, { f: F(145) - 3, cut: true, s: C14b }],
  [SID.ride]: [{ f: A("ride"), sec: true, s: R15a }],
  [SID.crowd]: [{ f: A("crowd"), s: G16a }, { f: F(167) - 3, dur: 40, s: G16b }],
  [SID.lamps]: [{ f: A("lamps"), s: L17a }],
  [SID.chile]: [{ f: A("chile"), s: X18a }, { f: F(185) - 3, cut: true, s: X18b }],
};
/** is the lens of shot id at frame f looking at the cut (section view)? */
export const secAt = (id: number, f: number) => {
  let s = false;
  for (const k of CAMS[id]) if (f >= k.f || k === CAMS[id][0]) s = !!k.sec;
  return s;
};

// impact kicks (time, strength): the pond giving way, the drill breaking through, the knocks, the capsule landing
const KICKS: [number, number][] = [[TBR, 1.4], [TBREAK, 0.7], [TKNOCK, 0.4], [TKNOCK + 0.28, 0.4], [TKNOCK + 0.56, 0.4]];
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
  { f: 0, cInf: 9, focus: () => [RIG[0], 1.5, -0.8] }, // the rig and the capsule
  { f: F(11) - 3, cInf: 0 }, // section: everything is on the cut plane
  { f: A("est"), cInf: 0 },
  { f: A("tub"), cInf: 12, focus: () => [TUB[0], 0.36, 0] },
  { f: A("pocket"), cInf: 0 },
  { f: A("wait"), cInf: 11, focus: () => [18.5, 1.5, -8.2] },
  { f: A("insist"), cInf: 10, focus: () => [60.5, 1.5, -7.2] },
  { f: A("drill"), cInf: 0 },
  { f: A("tea"), cInf: 13, focus: () => [BORE_X, 0.9, -0.5] },
  { f: A("bomb"), cInf: 10, focus: () => [RIG[0], 2.0, -0.5] },
  { f: A("ride"), cInf: 0 },
  { f: A("crowd"), cInf: 9, focus: () => [RIG[0], 1.5, -1.2] },
  { f: F(167) - 3, dur: 30, cInf: 0 },
  { f: A("lamps"), cInf: 7, focus: () => [SHAFT_X, 0.7, LAMPS_Z + 12] },
  { f: A("chile"), cInf: 9, focus: () => [CHILE[0], 1.8, CHILE[2]] },
  { f: F(185) - 3, dur: 30, cInf: 0 },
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
  // the families' side of the rope: a bush at the frame edge
  { a: A("wait"), b: SHOTS[SID.wait - 1].b, kit: "plant_bushDetailed", pos: [24.6, 0, 0.4], s: 1.0, yaw: 0.4 },
];
