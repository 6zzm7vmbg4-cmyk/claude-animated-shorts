// Timeline of the Apollo 13 short ("A Square Filter, a Round Hole"): every shot, camera key, kick and reaction is tied
// to a WORD of the voice-over (words.json, [{w, s, e}] in seconds), so a new voice only means a new words.json.
// Four sets, each its own group in world.ts: SPACE (the docked Apollo stack at the origin, Earth, Moon, stars), the
// lunar-module CABIN, MISSION CONTROL + the engineers' TABLE, and the OCEAN for the splashdown. Camera grammar as in
// the bridge / molasses shorts: smootherstep glides, creeping push-ins, hard cuts on big reframes, flip kicks on impacts.
import WORDS from "./words.json";

export const FPS = 30;
export type V3 = [number, number, number];

type Word = { w: string; s: number; e: number };
const WD = WORDS as Word[];
/** onset of word i in seconds, and its frame */
export const W = (i: number) => WD[Math.max(0, Math.min(i, WD.length - 1))].s;
export const WE = (i: number) => WD[Math.max(0, Math.min(i, WD.length - 1))].e;
export const WF = (i: number) => Math.round(W(i) * FPS);
export const VOICE_END = WD[WD.length - 1].e;
export const TOTAL = Math.round((VOICE_END + 2.0) * FPS);

export const D0 = 0;
export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
export const easeOut = (u: number) => 1 - (1 - clamp01(u)) ** 4;

// ---------------- the places ----------------
// SPACE: the stack lies along +x: engine bell (x -9.6) | service module (-7.4..0) | command module cone (0..3.4) |
// docked lunar module (ascent stage 3.6..6.3, descent stage 6.3..8.1, legs to ~10.4)
export const SM_R = 1.96, SM_X0 = -7.4, SM_X1 = 0;
export const CM_H = 3.4;
export const LM_X = 3.6; // docking tunnel / top of the ascent stage
export const BAY: V3 = [-3.6, 0, SM_R]; // sector 4 panel centre (faces +z, toward most lenses)
export const EARTH: V3 = [-600, -40, -600]; export const EARTH_R = 70;
export const MOON: V3 = [520, 30, -780]; export const MOON_R = 135;
// CABIN (lunar module interior): floor y 0, x in [-1.9, 1.9], z in [-1.4, 1.4] around C0; no back wall (cutaway)
export const C0: V3 = [400, 0, 0];
export const cab = (x: number, y: number, z: number): V3 => [C0[0] + x, C0[1] + y, C0[2] + z];
export const SOCKET: V3 = cab(1.88, 1.25, -0.35); // the round LiOH socket on the right wall
export const LAMP: V3 = cab(0.0, 2.02, -1.36); // CO2 warning lamp on the front panel
export const MAILBOX: V3 = cab(1.7, 1.05, -0.35); // the finished adapter, taped to the socket
// MISSION CONTROL: three tiered console rows facing the front wall (-z) around M0
export const M0: V3 = [-400, 0, 0];
export const ROWS = [{ z: -2, y: 0 }, { z: 1.8, y: 0.4 }, { z: 5.6, y: 0.8 }];
// the engineers' table (a room of its own beside Mission Control)
export const T0: V3 = [-400, 0, 60];
// OCEAN: splashdown point
export const O0: V3 = [0, 0, 3000];

// ---------------- events ----------------
export const TB = W(20) - 0.05; // the oxygen tank blows just before "bang"
/** seconds after the blast for film time t (negative before) */
export const sinceBang = (t: number) => t - TB;
/** splash: the capsule touches the water just before "splash" */
export const TSPLASH = W(145) - 0.04;
/** capsule height above the water at film time t (parachutes) */
export const capsuleY = (t: number) => (t >= TSPLASH ? -0.35 + 0.25 * Math.exp(-(t - TSPLASH) * 2) * Math.cos((t - TSPLASH) * 9) : 8.0 * (TSPLASH - t) + 0.0);

// ---------------- shots ----------------
export type Light = "day" | "golden" | "space" | "cold";
export type SetName = "space" | "cabin" | "control" | "table" | "ocean";
export type Scene = "hook" | "sock" | "est" | "bang" | "problem" | "hide" | "cold" | "breath" | "spare" | "square" | "houston" | "table"
  | "build" | "splash" | "record" | "end";
export type ShotDef = { id: number; a: number; b: number; light: Light; set: Scene; place: SetName };
/** shot cut points: the cut lands 3 frames before its word */
const cutAt = (i: number) => WF(i) - 3;
const CUTS: [Scene, number][] = [
  ["hook", 0], ["sock", 6], ["est", 9], ["bang", 18], ["problem", 26], ["hide", 31], ["cold", 53], ["breath", 68], ["spare", 76],
  ["square", 91], ["houston", 98], ["table", 112], ["build", 132], ["splash", 140], ["record", 148], ["end", 166],
];
const META: Record<Scene, { light: Light; place: SetName }> = {
  hook: { light: "space", place: "space" }, sock: { light: "day", place: "cabin" }, est: { light: "space", place: "space" },
  bang: { light: "space", place: "space" }, problem: { light: "day", place: "cabin" }, hide: { light: "space", place: "space" },
  cold: { light: "cold", place: "cabin" }, breath: { light: "cold", place: "cabin" }, spare: { light: "cold", place: "cabin" },
  square: { light: "cold", place: "cabin" }, houston: { light: "day", place: "control" }, table: { light: "day", place: "table" },
  build: { light: "cold", place: "cabin" }, splash: { light: "day", place: "ocean" }, record: { light: "space", place: "space" },
  end: { light: "cold", place: "cabin" },
};
export const SHOTS: ShotDef[] = CUTS.map(([set, wi], k) => ({
  id: k + 1, a: k === 0 ? 0 : cutAt(wi), b: k + 1 < CUTS.length ? cutAt(CUTS[k + 1][1]) : TOTAL, ...META[set], set,
}));
export const SID: Record<Scene, number> = Object.fromEntries(SHOTS.map((s) => [s.set, s.id])) as Record<Scene, number>;
/** crossfades (frames) at place/time changes */
export const XFADE: Record<number, number> = { [SID.cold]: 10, [SID.splash]: 12, [SID.record]: 12 };
export const FLASH_AT = SHOTS[SID.est - 1].a;

export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];
export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (const s of SHOTS) {
    const x = XFADE[s.id];
    if (x && f >= s.a - x / 2 && f < s.a + x / 2) return [{ id: s.id - 1, alpha: 1 }, { id: s.id, alpha: (f - (s.a - x / 2) + 1) / (x + 1) }];
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};
/** the CO2 warning lamp: off before "breath", glowing from "dioxide", off again once the adapter works ("clears") */
export const lampAt = (id: number, t: number) => {
  const s = SHOTS[id - 1].set;
  if (s === "problem") return Math.sin(t * 14) > 0 ? 1 : 0.15; // master alarm flashing
  if (s === "breath") return t > W(75) - 0.1 ? 0.55 + 0.45 * Math.sin(t * 9) : t > W(70) ? 0.35 : 0;
  if (s === "spare" || s === "square") return 0.55 + 0.45 * Math.sin(t * 9);
  if (s === "build") return t < W(138) ? 0.55 + 0.45 * Math.sin(t * 9) : 0;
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
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sa = (s: Scene) => SHOTS[SID[s] - 1].a;
/** slow orbit of the lens around a point (space shots drift) */
const orbit = (c: V3, r: number, h: number, a0: number, w: number, f: number, f0: number): V3 =>
  [c[0] + r * Math.sin(a0 + w * (f - f0)), c[1] + h, c[2] + r * Math.cos(a0 + w * (f - f0))];

const F = WF;
// SPACE
const STACK: V3 = [0.5, 0, 0];
// hook: the stack drifting past in the black, the Earth behind it
const H1 = (f: number) => dolly(orbit(STACK, 31, 6, 0.78, -0.0012, f, 0), [0.5, 0, 0], pushK(f, 0, 0.0022), { fov: 40, roll: -0.05 });
// est: the stack heading for a huge Moon, lens behind the engine bell looking along the stack
// the lens sits on the far side of the stack from the Moon, a little above, so the Moon rises behind it
const E3a = (f: number) => { const u = (f - sa("est")) / 130; return dolly([-15.5 + 2.5 * u, 7.5 - 1.0 * u, 23.3 - 1.5 * u], [0.7, 3.9, -1.6], pushK(f, sa("est"), 0.0022), { fov: 42, roll: 0.04 }); };
// bang: close on sector 4 of the service module; hard creep, then kicks
const B4a = (f: number) => dolly(add(BAY, [6.0, 2.6, 16]), add(BAY, [3.0, 0.0, 0]), pushK(f, sa("bang"), 0.0028, 0.006, 26), { fov: 42 });
const B4b = (f: number) => dolly(add(BAY, [8.0, 3.2, 19]), add(BAY, [2.2, 0.3, 3.0]), pushK(f, F(21) - 3, 0.0018), { fov: 42, roll: -0.04 });
// hide: the crippled stack venting (wide), then the lunar module close, then far: the Earth tiny behind
const D6a = (f: number) => dolly(orbit(STACK, 24, -3, 0.7, 0.0011, f, sa("hide")), [0, 0, 0], pushK(f, sa("hide"), 0.0015), { fov: 42, roll: 0.05 });
const D6b = (f: number) => dolly([19.5, 4.2, 13.5], [6.4, 0.2, 0], pushK(f, F(37) - 3, 0.002, 0.005, 30), { fov: 40 });
const D6c = (f: number) => dolly([27, 7, 31], [-90, -6, -90], pushK(f, F(48) - 3, 0.0012), { fov: 38, roll: -0.03 });
// record: the stack swinging past the far side of the Moon
const R15 = (f: number) => { const u = (f - sa("record")) / 170; return dolly([-25 + 6 * u, -4 - 2 * u, 37.4 - 3 * u], [1.5, -1.0, -2.5], pushK(f, sa("record"), 0.0016), { fov: 38, roll: 0.06 }); };
// CABIN (lens behind the missing back wall, looking at the front panel)
const S2 = (f: number) => dolly(cab(-0.05, 1.68, 2.5), cab(-0.42, 1.55, -0.5), pushK(f, sa("sock"), 0.003, 0.007, 30), { fov: 38, roll: 0.04 });
const P5 = (f: number) => dolly(cab(0.6, 1.7, 2.4), cab(-0.6, 1.55, -0.6), pushK(f, sa("problem"), 0.0028, 0.006, 26), { fov: 40, roll: -0.04 });
const C7a = (f: number) => dolly(cab(0.15, 1.75, 3.9), cab(0, 1.25, -0.6), pushK(f, sa("cold"), 0.0018), { fov: 42 });
const C7b = (f: number) => dolly(cab(-0.4, 1.65, 2.2), cab(-0.75, 1.55, -0.5), pushK(f, F(59) - 3, 0.0026, 0.006, 30), { fov: 38, roll: 0.035 });
const B8 = (f: number) => dolly(cab(0.45, 1.62, 1.3), cab(0.75, 1.55, -0.5), pushK(f, sa("breath"), 0.003), { fov: 40, roll: -0.035 });
const B8b = (f: number) => dolly(cab(0.2, 1.75, 2.0), cab(0.4, 1.7, -1.0), pushK(f, F(71) - 3, 0.0025), { fov: 42 });
const S9a = (f: number) => dolly(cab(-0.5, 1.6, 2.5), cab(0.3, 1.3, -0.4), pushK(f, sa("spare"), 0.0022), { fov: 40, roll: 0.03 });
const S9b = (f: number) => dolly(cab(-0.9, 1.5, 2.2), cab(0.0, 1.0, -0.2), pushK(f, F(87) - 3, 0.0022, 0.005, 28), { fov: 42 });
const Q10a = (f: number) => dolly(cab(0.7, 1.4, 0.9), cab(1.1, 1.3, -0.2), pushK(f, sa("square"), 0.003, 0.008, 26), { fov: 36, roll: -0.04 });
const Q10b = (f: number) => dolly(cab(0.35, 1.35, 0.45), SOCKET, pushK(f, F(94) - 3, 0.003, 0.007, 24), { fov: 36, roll: 0.03 });
const U13 = (f: number) => dolly(cab(0.1, 1.5, 2.2), cab(1.25, 1.25, -0.5), pushK(f, sa("build"), 0.003), { fov: 44, roll: 0.03 });
const N16 = (f: number) => dolly(cab(0.55, 1.3, 0.7), add(MAILBOX, [0.05, 0, 0]), pushK(f, sa("end"), 0.0025, 0.006, 30), { fov: 38, roll: -0.03 });
// MISSION CONTROL (lens near the front wall, looking back over the consoles at the controllers)
const M11a = (f: number) => dolly(add(M0, [0.5, 3.0, -5.8]), add(M0, [-0.2, 1.25, 2.2]), pushK(f, sa("houston"), 0.0018), { fov: 42, roll: 0.03 });
const M11b = (f: number) => dolly(add(M0, [-0.8, 1.62, -3.7]), add(M0, [-1.5, 1.52, -1.15]), pushK(f, F(110) - 3, 0.003, 0.007, 26), { fov: 40 });
// TABLE (the engineers behind the table, lens in front of it)
const T12a = (f: number) => dolly(add(T0, [0.3, 1.9, 3.9]), add(T0, [0, 1.15, -0.2]), pushK(f, sa("table"), 0.0016), { fov: 40 });
const T12b = (f: number) => dolly(add(T0, [0.1, 1.5, 2.9]), add(T0, [-0.02, 1.0, -0.2]), pushK(f, F(121) - 3, 0.0018, 0.004, 30), { fov: 46, roll: 0.03 });
const T12c = (f: number) => dolly(add(T0, [0.32, 1.38, 1.6]), add(T0, [0.2, 0.98, 0.3]), pushK(f, F(129) - 3, 0.002, 0.007, 24), { fov: 38, roll: -0.04 });
// OCEAN: low over the swell, the capsule under its three chutes coming down; tilt down to the splash
const O14 = (f: number): Shot => {
  const t = T(f), y = Math.max(0, capsuleY(t)), k = smooth((t - (W(140) - 0.1)) / (TSPLASH - W(140)));
  return { pos: add(O0, [16, 3.0 + 0.4 * k, 58 - 8 * k]), look: add(O0, [0, 5 + 0.9 * y - 2 * k, 0]), fov: 46, roll: 0.03 };
};

const CAMS: Record<number, Key[]> = {
  [SID.hook]: [{ f: 0, s: H1 }],
  [SID.sock]: [{ f: sa("sock"), s: S2 }],
  [SID.est]: [{ f: sa("est"), s: E3a }],
  [SID.bang]: [{ f: sa("bang"), s: B4a }, { f: F(21) - 3, cut: true, s: B4b }],
  [SID.problem]: [{ f: sa("problem"), s: P5 }],
  [SID.hide]: [{ f: sa("hide"), s: D6a }, { f: F(37) - 3, cut: true, s: D6b }, { f: F(48) - 3, cut: true, s: D6c }],
  [SID.cold]: [{ f: sa("cold"), s: C7a }, { f: F(59) - 3, cut: true, s: C7b }],
  [SID.breath]: [{ f: sa("breath"), s: B8 }, { f: F(71) - 3, dur: 30, s: B8b }],
  [SID.spare]: [{ f: sa("spare"), s: S9a }, { f: F(87) - 3, cut: true, s: S9b }],
  [SID.square]: [{ f: sa("square"), s: Q10a }, { f: F(94) - 3, cut: true, s: Q10b }],
  [SID.houston]: [{ f: sa("houston"), s: M11a }, { f: F(110) - 3, cut: true, s: M11b }],
  [SID.table]: [{ f: sa("table"), s: T12a }, { f: F(121) - 3, cut: true, s: T12b }, { f: F(129) - 3, cut: true, s: T12c }],
  [SID.build]: [{ f: sa("build"), s: U13 }],
  [SID.splash]: [{ f: sa("splash"), s: O14 }],
  [SID.record]: [{ f: sa("record"), s: R15 }],
  [SID.end]: [{ f: sa("end"), s: N16 }],
};

// impact kicks (time, strength): the blast, the square canister bonking the round socket, the splash, the sock landing
export const BONK = W(97) - 0.05;
const KICKS: [number, number][] = [[TB, 1.8], [TB + 0.25, 0.7], [BONK, 0.6], [TSPLASH, 0.8], [W(131) - 0.03, 0.35]];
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
  { f: 0, cInf: 0 },
  { f: sa("sock"), cInf: 13 },
  { f: sa("est"), cInf: 0 },
  { f: sa("problem"), cInf: 12, focus: () => cab(-0.6, 1.6, -0.6) },
  { f: sa("hide"), cInf: 0 },
  { f: sa("cold"), cInf: 7, focus: () => cab(0, 1.6, -0.5) },
  { f: F(59) - 3, cInf: 12, focus: () => cab(-0.75, 1.6, -0.5) },
  { f: sa("breath"), cInf: 13, focus: () => cab(0.75, 1.6, -0.5) },
  { f: F(71) - 3, dur: 20, cInf: 8, focus: () => cab(0.6, 1.7, -0.6) },
  { f: sa("spare"), cInf: 10, focus: () => cab(0.2, 1.5, -0.3) },
  { f: sa("square"), cInf: 14, focus: () => cab(1.15, 1.3, -0.25) },
  { f: F(94) - 3, cInf: 14 },
  { f: sa("houston"), cInf: 7, focus: () => add(M0, [-0.5, 1.6, 1.9]) },
  { f: F(110) - 3, cInf: 12, focus: () => add(M0, [-1.5, 1.55, -1.15]) },
  { f: sa("table"), cInf: 9, focus: () => add(T0, [0, 1.2, -0.3]) },
  { f: F(121) - 3, cInf: 12, focus: () => add(T0, [0.05, 0.98, -0.1]) },
  { f: F(129) - 3, cInf: 14, focus: () => add(T0, [0.2, 0.95, 0.36]) },
  { f: sa("build"), cInf: 10, focus: () => MAILBOX },
  { f: sa("splash"), cInf: 0 },
  { f: sa("end"), cInf: 13, focus: () => MAILBOX },
];
export const dofAt = (f: number) => {
  let i = 0; while (i + 1 < DOF.length && f >= DOF[i + 1].f) i++;
  const d = DOF[i], p = DOF[Math.max(0, i - 1)];
  const k = d.dur ? Math.min(1, (f - d.f) / d.dur) : 1;
  return { cInf: p.cInf + (d.cInf - p.cInf) * k, focus: d.focus };
};
export const keyEnd = (id: number, f: number) => {
  let e = 0;
  for (const k of CAMS[id]) if (f >= k.f) e = k.f + (k.cut ? 0 : k.dur ?? 24);
  return Math.max(f, e);
};
