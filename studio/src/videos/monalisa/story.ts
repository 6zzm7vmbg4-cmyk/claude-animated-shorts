// Timeline of the Mona Lisa short ("You Steal It"): every shot, camera key, kick and reaction is tied to a WORD of the
// voice-over (words.json, [{w, s, e}] in seconds), so a new voice only means a new words.json.
// One three.js world holds several sets far apart from each other: Paris outside (the Seine, the Louvre's long river
// wing, the left bank), and the interiors: the Salon Carre (the gallery of the Mona Lisa), the service stairwell with
// the courtyard door, the police office, Peruggia's room in Paris and the hotel room in Florence.
// Camera grammar as in the bridge short: smootherstep glides, creeping push-ins, hard cuts on big reframes, flip kicks.
import WORDS from "./words.json";
import type { LightName } from "./lights";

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
export const TOTAL = Math.round((VOICE_END + 2.0) * FPS);

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
export const easeOut = (u: number) => 1 - (1 - clamp01(u)) ** 4;

// ---------------- the places ----------------
// Paris: the Seine runs along x; the Louvre's river wing (Grande Galerie) faces it at z = LOUVRE_Z
export const WATER_Y = -3.5;
export const QUAY_N = -6, QUAY_S = -70; // quay walls (north bank = Louvre side)
export const LOUVRE_Z = 8;
// the Salon Carre: inner x in [G-9, G+9], z in [-7, 7], walls 9 m high, skylight above; the Mona Lisa hangs on the
// north wall (z = -7, facing +z) at MONA, the storeroom door just right of her
export const GX = 1000;
export const GAL = { x0: GX - 9, x1: GX + 9, z0: -7, z1: 7, h: 9 };
export const MONA: V3 = [GX, 1.75, -6.86]; // centre of the painted panel (77 x 53 cm) in its frame on the wall
export const PANEL_W = 0.53, PANEL_H = 0.77;
export const DOOR_G: V3 = [GX + 2.6, 0, -7]; // storeroom door (hinge on its left edge)
// the service stairwell: top landing at y = 0 (z 1..4), 25 steps down toward -z, bottom landing at y = STAIR_Y,
// courtyard door in the wall at z = DOOR_Z
export const SX = 1100, STAIR_Y = -4.5, STEP0_Z = 1.0, STEP_RUN = 0.3, NSTEP = 25, DOOR_Z = -10.2;
export const stepTop = (z: number) => (z >= STEP0_Z ? 0 : z <= STEP0_Z - NSTEP * STEP_RUN ? STAIR_Y : -Math.ceil((STEP0_Z - z) / STEP_RUN) * (-STAIR_Y / NSTEP));
export const FRAME_STEP: V3 = [SX + 0.45, stepTop(-1.1), -1.1]; // where the frame and glass case are left
export const OX = 1200; // police office
export const DESK: V3 = [OX, 0, -1.0];
export const PX = 1300; // Peruggia's room, Paris
export const TRUNK_P: V3 = [PX + 0.4, 0, -1.25];
export const FX = 1400; // hotel room, Florence
export const TRUNK_F: V3 = [FX - 0.05, 0, -1.15];

// ---------------- shots ----------------
export type Light = LightName;
export type Scene = "hook" | "est" | "gallery" | "hide" | "who" | "theft" | "frame" | "stairs" | "door" | "news" | "police"
  | "trunk" | "florence" | "hooks" | "famous" | "wink";
export type MonaState = "hung" | "case" | "lift" | "gone";
export type ShotDef = { id: number; a: number; b: number; light: Light; set: Scene; mona: MonaState; year: number };
/** shot cut points: the cut lands 3 frames before its word */
const cutAt = (i: number) => WF(i) - 3;
const CUTS: [Scene, number][] = [
  ["hook", 0], ["est", 11], ["gallery", 14], ["hide", 25], ["who", 37], ["theft", 45], ["frame", 57], ["stairs", 64], ["door", 86],
  ["news", 99], ["police", 106], ["trunk", 128], ["florence", 143], ["hooks", 151], ["famous", 168], ["wink", 180],
];
const META: Record<Scene, { light: Light; mona: MonaState; year: number }> = {
  hook: { light: "day", mona: "hung", year: 1914 },
  est: { light: "day", mona: "hung", year: 1911 },
  gallery: { light: "day", mona: "hung", year: 1911 },
  hide: { light: "night", mona: "hung", year: 1911 },
  who: { light: "golden", mona: "case", year: 1910 },
  theft: { light: "day", mona: "lift", year: 1911 },
  frame: { light: "day", mona: "gone", year: 1911 },
  stairs: { light: "day", mona: "gone", year: 1911 },
  door: { light: "day", mona: "gone", year: 1911 },
  news: { light: "day", mona: "gone", year: 1911 },
  police: { light: "day", mona: "gone", year: 1911 },
  trunk: { light: "day", mona: "gone", year: 1912 },
  florence: { light: "day", mona: "gone", year: 1913 },
  hooks: { light: "day", mona: "gone", year: 1911 },
  famous: { light: "day", mona: "hung", year: 1914 },
  wink: { light: "golden", mona: "gone", year: 1911 },
};
export const SHOTS: ShotDef[] = CUTS.map(([set, wi], k) => ({
  id: k + 1, a: k === 0 ? 0 : cutAt(wi), b: k + 1 < CUTS.length ? cutAt(CUTS[k + 1][1]) : TOTAL, ...META[set], set,
}));
export const SID: Record<Scene, number> = Object.fromEntries(SHOTS.map((s) => [s.set, s.id])) as Record<Scene, number>;
/** crossfades (frames) at time jumps: into and out of the flashback, to the trunk years, Florence, the reopening, 1914 */
export const XFADE: Record<number, number> = {
  [SID.gallery]: 8, [SID.hide]: 10, [SID.who]: 10, [SID.theft]: 10, [SID.trunk]: 10, [SID.florence]: 8, [SID.hooks]: 12, [SID.famous]: 14,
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

// ---------------- story beats (seconds) ----------------
export const T_LIFT = W(52) - 0.1; // he lifts her off the hooks on "lifts"
/** lift progress 0 on the wall .. 1 in his arms, 1 m out from the wall */
export const liftAt = (t: number) => smooth((t - T_LIFT) / 0.9);
export const T_DOOR_OPEN = W(95) - 0.05; // the plumber opens the door on "opens"
export const doorOpen = (t: number) => smooth((t - T_DOOR_OPEN) / 0.7);
export const T_KNOB = W(90); // the doorknob comes off on "locked"
export const T_LID = W(132) - 0.1; // trunk lid opens on "In a trunk"
export const T_LID_F = W(147) - 0.1; // Florence: the lid opens for the dealer on "sell"
export const lidAt = (id: number, t: number) => (id === SID.trunk ? smooth((t - T_LID) / 0.6) : id === SID.florence ? smooth((t - T_LID_F) / 0.6) : 0);
export const T_HEADS = W(121) - 0.1; // the stone heads land on the desk on "bought"
export const T_SMOCK = W(81) - 0.1; // the panel goes under the smock on "fits"
export const T_PEEK = W(30) - 0.1; // the cupboard door creaks open on "hiding"
export const doorG = (id: number, t: number) => {
  const s = SHOTS[id - 1];
  if (s.set === "hide") return 0.42 * smooth((t - T_PEEK) / 0.8);
  if (s.set === "theft") return 1.25;
  return 0;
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
/** pull-out: the inverse of a push-in (distance grows) */
const pullK = (f: number, f0: number, rate: number) => Math.exp(rate * Math.max(0, f - f0));

const F = WF;
const S0 = (sc: Scene) => SHOTS[SID[sc] - 1].a;
const [MX, MY, MZ] = MONA;
// where people stand
export const PERU_HIDE: V3 = [GX + 2.95, 0, -7.25]; // behind the cupboard door, peeking
export const PERU_WHO: V3 = [GX + 0.62, 0, -6.15];
export const PERU_LIFT: V3 = [GX + 0.05, 0, -5.75];
export const PERU_TOP: V3 = [SX - 0.1, 0, 1.6]; // top of the stairs
export const PERU_DOOR: V3 = [SX + 0.15, STAIR_Y, DOOR_Z + 0.75];
export const COP: V3 = [OX - 0.15, 0, -2.0];
export const PICASSO: V3 = [OX + 0.85, 0, 0.35];
export const PERU_ROOM: V3 = [PX - 0.55, 0, -0.9];
export const PERU_FLO: V3 = [FX - 0.72, 0, -0.45];
export const DEALER: V3 = [FX + 0.62, 0, -0.55];

// shot 1 (hook, 1914): behind the crowd pressing toward the small portrait; creeping in over their heads
const H1 = (f: number) => dolly([MX + 0.7, 2.75, 3.6], [MX, 1.8, MZ], pushK(f, 0, 0.0032), { fov: 40 });
// shot 2 (Paris, 1911): aerial from the east over the Seine, the Louvre's river wing on the right, the tower far ahead
const E2 = (f: number) => zoom([95, 26, -48], [-40, 9, 4], 46, pushK(f, S0("est"), 0.002), { roll: 0.02 });
// shot 3 (gallery): visitors stroll past; then closer on the small portrait on "portrait"
const G3a = (f: number) => dolly([MX + 4.2, 1.65, 2.6], [MX - 0.6, 2.4, MZ], pushK(f, S0("gallery"), 0.0022), { fov: 46 });
const G3b = (f: number) => dolly([MX + 0.35, 1.7, MZ + 2.2], [MX, MY + 0.05, MZ], pushK(f, F(19) - 3, 0.0025, 0.006, 30), { fov: 36, roll: -0.02 });
// shot 4 (hide, night): low by the cupboard door; on "next to her" the lens slides over to take her in too
const D4a = (f: number) => dolly([GX + 0.9, 1.55, -3.3], [GX + 2.75, 1.6, -7.0], pushK(f, S0("hide"), 0.0025), { fov: 40 });
const D4b = (f: number) => dolly([GX + 0.6, 1.5, -3.6], [GX + 1.35, 1.6, -7.0], pushK(f, F(34) - 3, 0.0022), { fov: 44, roll: 0.03 });
// shot 5 (1910 flashback): Peruggia at the wall, fitting the glass case
const V5 = (f: number) => dolly([MX + 0.9, 1.7, MZ + 3.9], [MX + 0.3, 1.5, MZ + 0.4], pushK(f, S0("who"), 0.0025, 0.005, 30), { fov: 42 });
// shot 6 (Monday): the empty gallery in early light; cut in on "lifts" as he takes her off the wall
const M6a = (f: number) => zoom([GX + 7.5, 2.6, 5.6], [GX + 0.5, 2.2, -6.2], 50, pushK(f, S0("theft"), 0.0018));
const M6b = (f: number) => dolly([MX + 1.4, 1.55, MZ + 3.0], [MX + 0.05, 1.5, MZ + 0.8], pushK(f, F(51) - 3, 0.0025, 0.005, 30), { fov: 42, roll: -0.03 });
// shot 7 (the frame left on the stairs)
const R7 = (f: number) => dolly([SX - 0.2, FRAME_STEP[1] - 0.2, FRAME_STEP[2] - 3.4], [SX + 0.1, FRAME_STEP[1] + 0.85, FRAME_STEP[2] + 0.2], pushK(f, S0("frame"), 0.0025), { fov: 46 });
// shot 8 (how do you walk out?): from below on the stairs, looking up at him with the panel; then the panel close;
// then him with the panel hidden under the smock
const U8a = (f: number) => dolly([SX + 0.45, -2.2, -4.2], [PERU_TOP[0], 1.0, PERU_TOP[2]], pushK(f, S0("stairs"), 0.0022), { fov: 42 });
const U8b = (f: number) => dolly([PERU_TOP[0] + 0.25, 1.15, PERU_TOP[2] - 1.15], [PERU_TOP[0], 1.05, PERU_TOP[2] - 0.2], pushK(f, F(76) - 3, 0.0025, 0.005, 30), { fov: 38, roll: 0.03 });
const U8c = (f: number) => dolly([PERU_TOP[0] + 0.6, 1.3, PERU_TOP[2] - 2.6], [PERU_TOP[0], 1.15, PERU_TOP[2]], pushK(f, F(80) - 3, 0.0025, 0.005, 30), { fov: 40 });
// shot 9 (the locked door): bottom landing; push on the knob; wider when the plumber comes; light floods in
const L9a = (f: number) => dolly([SX + 1.3, STAIR_Y + 1.55, DOOR_Z + 3.4], [SX + 0.05, STAIR_Y + 1.3, DOOR_Z], pushK(f, S0("door"), 0.0025, 0.005, 30), { fov: 42 });
const L9b = (f: number) => dolly([SX + 1.55, STAIR_Y + 1.6, DOOR_Z + 4.1], [SX - 0.1, STAIR_Y + 1.35, DOOR_Z + 0.2], pushK(f, F(92) - 3, 0.002), { fov: 46, roll: 0.03 });
// shot 10 (newspapers): the quay in front of the Louvre
const N10 = (f: number) => dolly([14, 1.6, -2.5], [2, 3.2, LOUVRE_Z], pushK(f, S0("news"), 0.0025), { fov: 46, roll: -0.03 });
// shot 11 (police): the office wide; close on Picasso on "Pablo"; wider again for the stone heads on "Unluckily"
const P11a = (f: number) => dolly([OX + 2.2, 1.6, 3.1], [OX + 0.2, 1.3, -1.4], pushK(f, S0("police"), 0.0022), { fov: 44 });
const P11b = (f: number) => dolly([PICASSO[0] - 0.55, 1.55, PICASSO[2] + 1.75], [PICASSO[0], 1.45, PICASSO[2]], pushK(f, F(112) - 3, 0.002, 0.006, 26), { fov: 38, roll: -0.03 });
const P11c = (f: number) => dolly([OX + 1.9, 1.45, 2.3], [OX + 0.35, 1.0, -0.8], pushK(f, F(119) - 3, 0.002, 0.005, 30), { fov: 42 });
// shot 12 (the trunk in his room): wide, then looking down into the open trunk on "trunk"
const K12a = (f: number) => dolly([PX + 1.5, 1.7, 1.6], [PX - 0.1, 0.8, -1.2], pushK(f, S0("trunk"), 0.0025), { fov: 46 });
const K12b = (f: number) => dolly([TRUNK_P[0] + 1.15, 1.95, TRUNK_P[2] + 0.35], [TRUNK_P[0], 0.2, TRUNK_P[2]], pushK(f, F(134) - 3, 0.0022, 0.005, 30), { fov: 44, roll: 0.03 });
// shot 13 (Florence): Peruggia opens the trunk for the dealer
const Q13 = (f: number) => dolly([FX + 0.15, 1.75, 3.0], [FX - 0.05, 1.0, -0.8], pushK(f, S0("florence"), 0.0025, 0.005, 30), { fov: 46 });
// shot 14 (the reopening, 1911): the crowd staring at the empty wall; in on the four hooks on "stare"
const O14a = (f: number) => dolly([MX - 0.6, 2.6, 3.6], [MX, 1.8, MZ], pushK(f, S0("hooks"), 0.0028), { fov: 40 });
const O14b = (f: number) => dolly([MX + 0.15, 1.8, MZ + 1.9], [MX, MY, MZ], pushK(f, F(163) - 3, 0.003, 0.007, 36), { fov: 34, roll: 0.02 });
// shot 15 (1914): back to the hook's framing, slowly pulling out over the crowd
const C15 = (f: number) => dolly([MX + 0.7, 2.7, 3.0], [MX, 1.8, MZ], pullK(f, S0("famous"), 0.0035), { fov: 40 });
// shot 16 (wink): him at the open courtyard door in the morning light
const Z16 = (f: number) => dolly([SX + 0.55, STAIR_Y + 1.5, DOOR_Z + 2.4], [PERU_DOOR[0], STAIR_Y + 1.45, PERU_DOOR[2]], pushK(f, S0("wink"), 0.003, 0.006, 26), { fov: 40 });

const CAMS: Record<number, Key[]> = {
  [SID.hook]: [{ f: 0, s: H1 }],
  [SID.est]: [{ f: S0("est"), s: E2 }],
  [SID.gallery]: [{ f: S0("gallery"), s: G3a }, { f: F(19) - 3, cut: true, s: G3b }],
  [SID.hide]: [{ f: S0("hide"), s: D4a }, { f: F(34) - 3, dur: 26, s: D4b }],
  [SID.who]: [{ f: S0("who"), s: V5 }],
  [SID.theft]: [{ f: S0("theft"), s: M6a }, { f: F(51) - 3, cut: true, s: M6b }],
  [SID.frame]: [{ f: S0("frame"), s: R7 }],
  [SID.stairs]: [{ f: S0("stairs"), s: U8a }, { f: F(76) - 3, cut: true, s: U8b }, { f: F(80) - 3, cut: true, s: U8c }],
  [SID.door]: [{ f: S0("door"), s: L9a }, { f: F(92) - 3, cut: true, s: L9b }],
  [SID.news]: [{ f: S0("news"), s: N10 }],
  [SID.police]: [{ f: S0("police"), s: P11a }, { f: F(112) - 3, cut: true, s: P11b }, { f: F(119) - 3, cut: true, s: P11c }],
  [SID.trunk]: [{ f: S0("trunk"), s: K12a }, { f: F(134) - 3, cut: true, s: K12b }],
  [SID.florence]: [{ f: S0("florence"), s: Q13 }],
  [SID.hooks]: [{ f: S0("hooks"), s: O14a }, { f: F(163) - 3, dur: 30, s: O14b }],
  [SID.famous]: [{ f: S0("famous"), s: C15 }],
  [SID.wink]: [{ f: S0("wink"), s: Z16 }],
};

// impact kicks (time, strength)
const KICKS: [number, number][] = [
  [T_LIFT + 0.2, 0.35], [W(63), 0.4], [T_KNOB, 0.45], [T_DOOR_OPEN, 0.7], [W(113), 0.5], [T_HEADS, 0.9], [T_LID, 0.5], [W(165), 0.6], [W(181), 0.8],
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

// ---------------- lens ----------------
export type Dof = { f: number; dur?: number; cInf: number; focus?: (f: number) => V3 };
export const DOF: Dof[] = [
  { f: 0, cInf: 9, focus: () => [MX, MY, MZ] }, // hook: the crowd soft, the painting sharp
  { f: S0("est"), cInf: 0 },
  { f: S0("gallery"), cInf: 6, focus: () => [GX + 1.6, 1.6, -3.2] },
  { f: F(19) - 3, cInf: 12, focus: () => [MX, MY, MZ] },
  { f: S0("hide"), cInf: 11, focus: () => [GX + 2.75, 1.6, -7.0] },
  { f: S0("who"), cInf: 11, focus: () => [PERU_WHO[0], 1.6, PERU_WHO[2]] },
  { f: S0("theft"), cInf: 0 },
  { f: F(51) - 3, cInf: 10, focus: () => [PERU_LIFT[0], 1.5, PERU_LIFT[2]] },
  { f: S0("frame"), cInf: 12, focus: () => [FRAME_STEP[0], FRAME_STEP[1] + 0.5, FRAME_STEP[2]] },
  { f: S0("stairs"), cInf: 7, focus: () => [PERU_TOP[0], 1.3, PERU_TOP[2]] },
  { f: F(76) - 3, cInf: 14, focus: () => [PERU_TOP[0], 1.05, PERU_TOP[2] - 0.2] },
  { f: F(80) - 3, cInf: 11, focus: () => [PERU_TOP[0], 1.5, PERU_TOP[2]] },
  { f: S0("door"), cInf: 11, focus: () => [PERU_DOOR[0], STAIR_Y + 1.5, PERU_DOOR[2]] },
  { f: S0("news"), cInf: 8, focus: () => [8, 1.6, -0.5] },
  { f: S0("police"), cInf: 9, focus: () => [PICASSO[0], 1.5, PICASSO[2]] },
  { f: F(112) - 3, cInf: 13, focus: () => [PICASSO[0], 1.6, PICASSO[2]] },
  { f: F(119) - 3, cInf: 10, focus: () => [DESK[0] + 0.3, 1.0, DESK[2]] },
  { f: S0("trunk"), cInf: 9, focus: () => [TRUNK_P[0], 0.6, TRUNK_P[2]] },
  { f: F(134) - 3, cInf: 12, focus: () => [TRUNK_P[0], 0.4, TRUNK_P[2]] },
  { f: S0("florence"), cInf: 10, focus: () => [FX - 0.2, 0.9, -0.8] },
  { f: S0("hooks"), cInf: 9, focus: () => [MX, MY, MZ] },
  { f: F(163) - 3, dur: 20, cInf: 13, focus: () => [MX, MY, MZ] },
  { f: S0("famous"), cInf: 9, focus: () => [MX, MY, MZ] },
  { f: S0("wink"), cInf: 11, focus: () => [PERU_DOOR[0], STAIR_Y + 1.6, PERU_DOOR[2]] },
];
export const dofAt = (f: number) => {
  let i = 0; while (i + 1 < DOF.length && f >= DOF[i + 1].f) i++;
  const d = DOF[i], p = DOF[Math.max(0, i - 1)];
  const k = d.dur ? Math.min(1, (f - d.f) / d.dur) : 1;
  return { cInf: p.cInf + (d.cInf - p.cInf) * k, focus: d.focus };
};

export type Fg = { a: number; b: number; kit: string; pos: V3; s?: number; yaw?: number };
export const FOREGROUND: Fg[] = [];
export const sAt = (_id: number, t: number) => t;
