// Timeline of the emu-war short ("The War Against Birds", Western Australia 1932). Every shot, camera key, kick and
// reaction is tied to a WORD of the voice-over (words.json, [{w, s, e}] in seconds), so a new voice only means a new
// words.json. Structure (user rule): a chain of open questions; the opening question is answered only at the end.
// World layout (metres, x east, z south, y up): a dirt road along x at z in [-3, 3]; the wheat paddock north of it
// behind a wire fence (z = -6.5, broken near x = -10); the farmyard (house, tank stand, windpump) at x ~ 36, z ~ -30;
// the scrub paddock south of the road (saltbush, gums), the dam at (75, 30), the lookout rise at (10, 60), the army
// camp at (-46, 20). Camera grammar as in the bridge short: smootherstep glides, creeping push-ins, hard cuts on big
// reframes, 7-frame flip kicks on impacts.
import WORDS from "./words.json";

export const FPS = 30;
export type V3 = [number, number, number];
export const D0 = 0;

type Word = { w: string; s: number; e: number };
const WD = WORDS as Word[];
export const W = (i: number) => WD[Math.max(0, Math.min(i, WD.length - 1))].s;
export const WE = (i: number) => WD[Math.max(0, Math.min(i, WD.length - 1))].e;
export const WF = (i: number) => Math.round(W(i) * FPS);
export const VOICE_END = WD[WD.length - 1].e;
export const TOTAL = Math.round((VOICE_END + 2.2) * FPS);

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
export const easeOut = (u: number) => 1 - (1 - clamp01(u)) ** 4;

// ---------------- the place ----------------
export const FENCE_Z = -6.5;
export const GAP_X0 = -13, GAP_X1 = -7; // posts at -13 and -7 stand, the one at -10 falls // the flattened stretch of fence
export const WHEAT = { x0: -160, x1: 160, z0: -170, z1: -7.6 };
export const YARD = { x0: 22, x1: 52, z0: -44, z1: -10 }; // no wheat in the farmyard
export const HOUSE: V3 = [37, 0, -30];
export const TANKSTAND: V3 = [27.5, 0, -24];
export const WINDPUMP: V3 = [47, 0, -19];
export const DAM: V3 = [75, 0, 30];
export const DAM_R: [number, number] = [15, 9];
export const RISE: V3 = [10, 0, 60];
export const RISE_H = 1.6, RISE_R = 7;
export const CAMP: V3 = [-46, 0, 20];
export const TABLE: V3 = [-46, 0, 19.2];
export const GUN_HOOK: V3 = [2.2, 0, -2.2]; // the Lewis gun of the opening, on the road edge, pointing north
export const GUN_DAM: V3 = [63, 0.55, 36.2]; // the ambush gun on the dam bank, pointing east-north-east
export const HOOK_EMU: V3 = [-3.2, 0, -11.5];

// ---------------- shots ----------------
export type Light = "day" | "golden";
export type Scene = "hook" | "invade" | "fence" | "farmers" | "arrive" | "bullets" | "ambush" | "chase" | "aim" | "lookout"
  | "count" | "again" | "tank" | "home";
export type ShotDef = { id: number; a: number; b: number; light: Light; set: Scene };
const cutAt = (i: number) => WF(i) - 3;
const CUTS: [Scene, number][] = [
  ["hook", 0], ["invade", 8], ["fence", 22], ["farmers", 30], ["arrive", 51], ["bullets", 61], ["ambush", 70], ["chase", 85],
  ["aim", 106], ["lookout", 115], ["count", 132], ["again", 154], ["tank", 163], ["home", 181],
];
const LIGHT: Record<Scene, Light> = {
  hook: "day", invade: "day", fence: "day", farmers: "day", arrive: "day", bullets: "day", ambush: "day", chase: "day",
  aim: "day", lookout: "day", count: "golden", again: "day", tank: "day", home: "golden",
};
export const SHOTS: ShotDef[] = CUTS.map(([set, wi], k) => ({
  id: k + 1, a: k === 0 ? 0 : cutAt(wi), b: k + 1 < CUTS.length ? cutAt(CUTS[k + 1][1]) : TOTAL, light: LIGHT[set], set,
}));
export const SID: Record<Scene, number> = Object.fromEntries(SHOTS.map((s) => [s.set, s.id])) as Record<Scene, number>;
/** crossfades (frames) at place/time changes */
export const XFADE: Record<number, number> = { [SID.ambush]: 8, [SID.count]: 12, [SID.again]: 10, [SID.home]: 12 };
export const FLASH_AT = SHOTS[1].a;
export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];
export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (const s of SHOTS) {
    const x = XFADE[s.id];
    if (x && f >= s.a - x / 2 && f < s.a + x / 2) return [{ id: s.id - 1, alpha: 1 }, { id: s.id, alpha: (f - (s.a - x / 2) + 1) / (x + 1) }];
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};

// ---------------- story events (seconds of film time) ----------------
/** the fence post at the gap falls on "flatten" */
export const POST_FALL = W(27) - 0.05;
/** the truck of "arrive": comes along the road from +x and stops at x = -4 */
export const TRUCK_STOP_X = -4;
export const truckArriveX = (t: number) => { const d = Math.max(0, W(56) - t); return TRUCK_STOP_X + 5 * d * d; };
/** the ambush: the gun fires on "fires" and jams on "jams" */
export const FIRE0 = W(81) - 0.05, JAM = W(84) - 0.04;
export const firing = (t: number) => t >= FIRE0 && t < JAM;
/** shots of the ambush gun (Lewis: ~9 rounds/s) */
export const SHOTS_AT: number[] = Array.from({ length: Math.max(0, Math.floor((JAM - FIRE0) * 9)) }, (_, k) => FIRE0 + k / 9);
/** the chase: the truck crosses the scrub paddock toward +x at 9 m/s, the emus run at 13.9 m/s (50 km/h) */
export const CHASE_Z = 22;
export const chaseTruckX = (t: number) => -40 + 9 * (t - SHOTS[SID.chase - 1].a / FPS);
/** the first shot at the lookout's flock (a distant bang) */
export const FIRST_SHOT = W(122) - 0.1;
/** home: the truck drives away west down the road */
export const homeTruckX = (t: number) => 2 - 6.5 * Math.max(0, t - W(182) + 0.4);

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
const A = (s: Scene) => SHOTS[SID[s] - 1].a;
const F = WF;

// 1 hook: low behind the gunner on the road edge, the emus standing in the wheat; then the emu's deadpan face
const H1a = (f: number) => dolly([5.9, 1.2, 1.3], [2.5, 1.15, -2.7], pushK(f, 0, 0.0025), { fov: 46, roll: 0.03 });
const H1b = (f: number) => dolly([HOOK_EMU[0] + 0.35, 1.72, HOOK_EMU[2] + 2.5], [HOOK_EMU[0], 1.68, HOOK_EMU[2]], pushK(f, F(6) - 3, 0.003, 0.008, 30), { fov: 32 });
// 2 invade: high over the scrub, the flocks streaming north across the road into the wheat
const I2a = (f: number) => zoom([-14, 24, 50], [6, 0, -6], 44, pushK(f, A("invade"), 0.0016));
// 3 fence: low at the broken fence; the post goes down on "flatten"
const N3a = (f: number) => dolly([-5.2, 1.2, 3.8], [-10, 0.9, -8.5], pushK(f, A("fence"), 0.0025, 0.006, 30), { fov: 44, roll: -0.03 });
// 4 farmers: three farmers in the fence gap looking at the ruined wheat (seen from the field); then the veteran close
export const FARMERS: V3[] = [[-10, 0, -4.4], [-11.7, 0, -3.8], [-8.3, 0, -4.0]];
const R4a = (f: number) => dolly([-7.8, 2.3, -11.5], [-10, 1.35, -4.4], pushK(f, A("farmers"), 0.0022), { fov: 40 });
const R4b = (f: number) => dolly([-9.3, 1.62, -8.0], [-10, 1.55, -4.4], pushK(f, F(39) - 3, 0.0022, 0.006, 28), { fov: 34, roll: 0.03 });
const R4c = (f: number) => dolly([-9.4, 1.6, -7.6], [-10, 1.55, -4.4], pushK(f, F(49) - 3, 0.002, 0.007, 26), { fov: 32, roll: 0.035 });
// 5 arrive: the army truck comes along the road and stops by the farmers
const V5a = (f: number) => dolly([-13.5, 1.55, 7.2], [-3, 1.5, 0], pushK(f, A("arrive"), 0.0018), { fov: 44 });
// 6 bullets: the crates and the two guns on the tray
const B6a = (f: number) => dolly([-0.8, 2.7, 4.6], [-2.6, 1.7, 1.3], pushK(f, A("bullets"), 0.0025, 0.005, 30), { fov: 40, roll: -0.03 });
// 7 ambush: behind the gunners on the dam bank; the emus walk in; closer on "fires"
const M7a = (f: number) => dolly([58.5, 2.4, 45.5], [67, 0.9, 33], pushK(f, A("ambush"), 0.0018), { fov: 44 });
const M7b = (f: number) => dolly([63.9, 1.35, 41.2], [62.9, 1.05, 36.3], pushK(f, F(80) - 3, 0.002, 0.006, 30), { fov: 44, roll: 0.035 });
// 8 chase: tracking beside the truck across the paddock; then from ahead, the truck falling behind
const C8a = (f: number) => { const x = chaseTruckX(T(f)); return { pos: [x + 1, 2.0, CHASE_Z + 9.5] as V3, look: [x + 3, 1.3, CHASE_Z] as V3, fov: 46, roll: 0.03 }; };
const C8b = (f: number) => { const x = chaseTruckX(T(F(91) - 3)) + 26 + 11 * (T(f) - W(91)); return { pos: [x, 1.4, CHASE_Z + 5.5] as V3, look: [x - 12, 1.3, CHASE_Z - 0.5] as V3, fov: 44, roll: -0.03 }; };
// 9 aim: the gunner on the stopped truck, a six-foot emu staring back
export const AIM_TRUCK: V3 = [20, 0, 18];
export const AIM_EMU: V3 = [27, 0, 9.5];
const G9a = (f: number) => dolly([29.8, 1.5, 7.7], [AIM_TRUCK[0], 1.7, AIM_TRUCK[2]], pushK(f, A("aim"), 0.002, 0.005, 30), { fov: 40 });
// 10 lookout: low under the rise, the lookout against the sky; then high, the flock splitting up
const L10a = (f: number) => dolly([RISE[0] - 6, 0.5, RISE[2] + 16], [RISE[0], RISE_H + 1.4, RISE[2]], pushK(f, A("lookout"), 0.0022), { fov: 34, roll: 0.03 });
const L10b = (f: number) => zoom([RISE[0] - 8, 24, RISE[2] + 34], [RISE[0], 0, RISE[2] - 2], 46, pushK(f, F(120) - 3, 0.0012));
// 11 count (golden): Meredith at his camp table; the heap of spent cases; back on him for "per bird"
const K11a = (f: number) => dolly([TABLE[0] + 2.3, 1.55, TABLE[2] + 3.1], [TABLE[0], 1.15, TABLE[2]], pushK(f, A("count"), 0.0022), { fov: 40 });
const K11b = (f: number) => dolly([TABLE[0] - 1.9, 0.9, TABLE[2] + 1.6], [TABLE[0] - 2.7, 0.25, TABLE[2] - 0.1], pushK(f, F(138) - 3, 0.0022, 0.006, 26), { fov: 38, roll: -0.03 });
const K11c = (f: number) => dolly([TABLE[0] + 1.2, 1.6, TABLE[2] + 2.0], [TABLE[0] - 0.1, 1.5, TABLE[2] - 0.6], pushK(f, F(145) - 3, 0.0022, 0.006, 26), { fov: 36, roll: 0.03 });
// 12 again: high wide over the wheat, emus everywhere again
const Q12a = (f: number) => zoom([-36, 9, 14], [4, 0, -40], 46, pushK(f, A("again"), 0.0015));
// 13 tank: low hero angle, an emu walking at the lens like a tank
export const TANK_EMU_Z0 = -4.2;
const T13a = (f: number) => dolly([0.6, 0.42, 5.0], [0, 1.35, -3], pushK(f, A("tank"), 0.0022, 0.004, 30), { fov: 50, roll: -0.04 });
// 14 home (golden): the truck drives off west down the road; an emu steps in on "stayed"
const E14a = (f: number) => dolly([12, 1.6, 4.2], [-14, 1.3, -0.5], pushK(f, A("home"), 0.0015), { fov: 40 });
const E14b = (f: number) => dolly([12.6, 1.62, 4.6], [9.4, 1.6, 1.3], pushK(f, F(186) - 3, 0.002, 0.005, 30), { fov: 36 });

const CAMS: Record<number, Key[]> = {
  [SID.hook]: [{ f: 0, s: H1a }, { f: F(6) - 3, cut: true, s: H1b }],
  [SID.invade]: [{ f: A("invade"), s: I2a }],
  [SID.fence]: [{ f: A("fence"), s: N3a }],
  [SID.farmers]: [{ f: A("farmers"), s: R4a }, { f: F(39) - 3, cut: true, s: R4b }, { f: F(49) - 3, dur: 20, s: R4c }],
  [SID.arrive]: [{ f: A("arrive"), s: V5a }],
  [SID.bullets]: [{ f: A("bullets"), s: B6a }],
  [SID.ambush]: [{ f: A("ambush"), s: M7a }, { f: F(80) - 3, cut: true, s: M7b }],
  [SID.chase]: [{ f: A("chase"), s: C8a }, { f: F(91) - 3, cut: true, s: C8b }],
  [SID.aim]: [{ f: A("aim"), s: G9a }],
  [SID.lookout]: [{ f: A("lookout"), s: L10a }, { f: F(120) - 3, cut: true, s: L10b }],
  [SID.count]: [{ f: A("count"), s: K11a }, { f: F(138) - 3, cut: true, s: K11b }, { f: F(145) - 3, cut: true, s: K11c }],
  [SID.again]: [{ f: A("again"), s: Q12a }],
  [SID.tank]: [{ f: A("tank"), s: T13a }],
  [SID.home]: [{ f: A("home"), s: E14a }, { f: F(185) - 3, dur: 30, s: E14b }],
};

// impact kicks (time, strength): the ambush gun, the jam, the first shot, the numbers, "tanks"
const KICKS: [number, number][] = [
  ...SHOTS_AT.map((t) => [t, 0.35] as [number, number]), [JAM, 0.9], [FIRST_SHOT, 0.5], [W(138), 0.45], [W(145), 0.45], [W(150), 0.6], [W(180), 0.5],
];
export const kickAt = (t: number) => {
  let a = 0;
  for (const [t0, g] of KICKS) {
    const n = Math.floor((t - t0) * FPS + 1e-6);
    if (n >= 0 && n < 7) a += g * (n % 2 ? -1 : 1) * (1 - n / 7) ** 1.5;
  }
  return a;
};
/** the truck's bounce in the chase (pitch, roll, lift) feeds the tracking camera a little */
export const bump = (t: number, k = 1): [number, number, number] => [
  k * (0.05 * Math.sin(t * 13.1) + 0.03 * Math.sin(t * 23.7 + 1)), k * (0.04 * Math.sin(t * 9.3 + 2) + 0.025 * Math.sin(t * 27.1)),
  k * Math.abs(0.09 * Math.sin(t * 11.3) + 0.05 * Math.sin(t * 19.9 + 0.5)),
];
export const camAt = (id: number, f: number): Cam => {
  let c = run(CAMS[id], f);
  const a = kickAt(T(f));
  if (id === SID.chase && f < F(91) - 3) { const [, r, l] = bump(T(f), 0.35); c = { ...c, pos: [c.pos[0], c.pos[1] + l, c.pos[2]], roll: c.roll + r * 0.5 }; }
  if (!a) return c;
  const d: V3 = [c.look[0] - c.pos[0], c.look[1] - c.pos[1], c.look[2] - c.pos[2]];
  const L = Math.hypot(...d), h = Math.hypot(d[0], d[2]) || 1;
  const m = (3 / 640) * Math.tan((c.fov * Math.PI) / 360) * L * a;
  return { ...c, look: [c.look[0] - (d[2] / h) * m, c.look[1] + 0.6 * m, c.look[2] + (d[0] / h) * m], roll: c.roll + a * 0.004 };
};

// ---------------- lens ----------------
export type Dof = { f: number; dur?: number; cInf: number; focus?: (f: number) => V3 };
export const DOF: Dof[] = [
  { f: 0, cInf: 8, focus: () => [GUN_HOOK[0], 0.6, GUN_HOOK[2] - 6] },
  { f: F(6) - 3, cInf: 15, focus: () => [HOOK_EMU[0], 1.68, HOOK_EMU[2]] },
  { f: A("invade"), cInf: 0 },
  { f: A("fence"), cInf: 9, focus: () => [-9.5, 1.0, -7.5] },
  { f: A("farmers"), cInf: 10, focus: () => [-10, 1.5, -4.4] },
  { f: F(39) - 3, cInf: 14, focus: () => [-10, 1.55, -4.4] },
  { f: A("arrive"), cInf: 0 },
  { f: A("bullets"), cInf: 12, focus: () => [-4.6, 1.4, 0.4] },
  { f: A("ambush"), cInf: 7, focus: () => [74, 1.0, 29] },
  { f: F(80) - 3, cInf: 12, focus: () => [GUN_DAM[0] + 1, 0.9, GUN_DAM[2] - 0.7] },
  { f: A("chase"), cInf: 0 },
  { f: A("aim"), cInf: 10, focus: () => [AIM_EMU[0], 1.6, AIM_EMU[2]] },
  { f: A("lookout"), cInf: 8, focus: () => [RISE[0], RISE_H + 1.6, RISE[2]] },
  { f: F(120) - 3, cInf: 0 },
  { f: A("count"), cInf: 12, focus: () => [TABLE[0] - 0.2, 1.4, TABLE[2] - 0.6] },
  { f: F(138) - 3, cInf: 14, focus: () => [TABLE[0] - 2.7, 0.25, TABLE[2] - 0.1] },
  { f: F(145) - 3, cInf: 13, focus: () => [TABLE[0] - 0.1, 1.5, TABLE[2] - 0.6] },
  { f: A("again"), cInf: 0 },
  { f: A("tank"), cInf: 9, focus: (f) => [0, 1.4, tankEmuZ(T(f))] },
  { f: A("home"), cInf: 0 },
  { f: F(185) - 3, dur: 30, cInf: 12, focus: () => [9.4, 1.6, 1.3] },
];
export const dofAt = (f: number) => {
  let i = 0; while (i + 1 < DOF.length && f >= DOF[i + 1].f) i++;
  const d = DOF[i], p = DOF[Math.max(0, i - 1)];
  const k = d.dur ? Math.min(1, (f - d.f) / d.dur) : 1;
  return { cInf: p.cInf + (d.cInf - p.cInf) * k, focus: d.focus };
};
/** the "tank" emu walks at the lens at 1.1 m/s */
export const tankEmuZ = (t: number) => TANK_EMU_Z0 + 1.1 * (t - A("tank") / FPS);

export type Fg = { a: number; b: number; kit: string; pos: V3; s?: number; yaw?: number };
export const FOREGROUND: Fg[] = [];
