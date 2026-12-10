// Timeline of the Schabowski short ("As Far As I Know"): every shot, camera key, kick and reaction is tied to a WORD
// of the voice-over (words.json, [{w, s, e}] in seconds), so a new voice only means a new words.json.
// Places: the Bornholmer Strasse checkpoint at the east end of the Boesebruecke (night), Berlin from the air with the
// Wall (dusk), the press room of the International Press Centre (lit interior), a corridor, a West Berlin living room.
// Camera grammar as in the bridge short: smootherstep glides, creeping push-ins, hard cuts, 7-frame flip kicks.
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
export const TOTAL = Math.round((VOICE_END + 2.2) * FPS);

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
export const easeOut = (u: number) => 1 - (1 - clamp01(u)) ** 4;

// ---------------- the places ----------------
// Bornholmer Strasse runs along z: East Berlin (Prenzlauer Berg) at +z, the bridge over the railway cut in the middle,
// West Berlin (Wedding) at -z. The checkpoint sits at the east end of the bridge.
export const BAR_Z = 44; // the barrier boom across the road
export const BAR_X0 = -6.2, BAR_LEN = 12.2, BAR_Y = 1.05; // pivot post at x = -6.2, boom along +x
export const BOOTH: V3 = [8.6, 0, 48.5]; // passport-control booth (window faces -x, the road)
export const CANOPY_Z0 = 46, CANOPY_Z1 = 58, CANOPY_Y = 5.2;
export const WALL_E = 37, WALL_W = -37; // the Wall along the rims of the railway cut (east rim, west rim)
export const CUT_Z = 34, CUT_Y = -7; // railway cut |z| < 34, track bed at y = -7
export const BRIDGE_HW = 8; // half width of the bridge deck
export const TVTOWER: V3 = [-420, 0, 760];
// interior sets far away from the street (x ~ 1000)
export const PR: V3 = [1000, 0, 0]; // press room centre; podium table along x at z = -3.5, audience at +z
export const TABLE_Z = -3.5, SEAT_Z = -4.3;
export const SCHAB_X = 1000;
export const CORR: V3 = [1040, 0, 0]; // corridor of the handoff
export const LR: V3 = [1000, 0, 60]; // West Berlin living room
export const TVSET: V3 = [998.2, 0.98, 57.0];
export const TVCAM: V3 = [1005.2, 0, 3.6]; // the East German TV camera on its tripod

// ---------------- shots ----------------
export type Light = "day" | "golden" | "night";
export type Crowd = "none" | "flood" | "walk" | "gather" | "end";
export type Scene = "hook" | "memo" | "est" | "press" | "yawn" | "handoff" | "read" | "ask" | "shuffle" | "live" | "guards"
  | "westtv" | "didnt" | "check" | "crowd" | "jaeger" | "stamp" | "open" | "end";
export type ShotDef = { id: number; a: number; b: number; light: Light; set: Scene; crowd: Crowd };
const cutAt = (i: number) => WF(i) - 3;
const CUTS: [Scene, number][] = [
  ["hook", 0], ["memo", 8], ["est", 16], ["press", 32], ["yawn", 44], ["handoff", 49], ["read", 69], ["ask", 84], ["shuffle", 89],
  ["live", 101], ["guards", 108], ["westtv", 115], ["didnt", 127], ["check", 129], ["crowd", 134], ["jaeger", 144], ["stamp", 154],
  ["open", 168], ["end", 179],
];
const META: Record<Scene, { light: Light; crowd: Crowd }> = {
  hook: { light: "night", crowd: "flood" }, memo: { light: "day", crowd: "none" }, est: { light: "golden", crowd: "none" },
  press: { light: "day", crowd: "none" }, yawn: { light: "day", crowd: "none" }, handoff: { light: "day", crowd: "none" },
  read: { light: "day", crowd: "none" }, ask: { light: "day", crowd: "none" }, shuffle: { light: "day", crowd: "none" },
  live: { light: "day", crowd: "none" }, guards: { light: "night", crowd: "none" }, westtv: { light: "day", crowd: "none" },
  didnt: { light: "night", crowd: "none" }, check: { light: "night", crowd: "walk" }, crowd: { light: "night", crowd: "gather" },
  jaeger: { light: "night", crowd: "gather" }, stamp: { light: "night", crowd: "gather" }, open: { light: "night", crowd: "gather" },
  end: { light: "night", crowd: "end" },
};
export const SHOTS: ShotDef[] = CUTS.map(([set, wi], k) => ({
  id: k + 1, a: k === 0 ? 0 : cutAt(wi), b: k + 1 < CUTS.length ? cutAt(CUTS[k + 1][1]) : TOTAL, ...META[set], set,
}));
export const SID: Record<Scene, number> = Object.fromEntries(SHOTS.map((s) => [s.set, s.id])) as Record<Scene, number>;
/** crossfades (frames) at place/time changes */
export const XFADE: Record<number, number> = { [SID.press]: 10, [SID.handoff]: 10, [SID.read]: 10, [SID.guards]: 10, [SID.westtv]: 8, [SID.check]: 8, [SID.end]: 10 };
export const FLASH_AT = SHOTS[SID.est - 1].a;

export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];
export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (const s of SHOTS) {
    const x = XFADE[s.id];
    if (x && f >= s.a - x / 2 && f < s.a + x / 2) return [{ id: s.id - 1, alpha: 1 }, { id: s.id, alpha: (f - (s.a - x / 2) + 1) / (x + 1) }];
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};

// ---------------- story state ----------------
/** the barrier opens just before "opened" (word 176) */
export const T_OPEN = W(176) - 0.12;
/** barrier boom lift 0 (down) .. 1 (up) for shot id at time t */
export const gateAt = (id: number, t: number) => {
  const s = SHOTS[id - 1].set;
  if (s === "hook" || s === "end") return 1;
  if (s === "open") return easeOut((t - T_OPEN) / 0.9);
  return 0;
};
/** seconds since the crowd started to flow through (hook: a flash-forward deep into the night) */
export const flowAt = (id: number, t: number) => {
  const s = SHOTS[id - 1].set;
  if (s === "hook") return 40 + t;
  if (s === "open") return t - T_OPEN - 0.5;
  if (s === "end") return 30 + (t - W(179));
  return -1;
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
const A = (s: Scene) => SHOTS[SID[s] - 1].a;
const F = WF;
const P = (x: number, y: number, z: number): V3 => [x, y, z];
const px = PR[0];

// hook: on the bridge, the crowd streaming through the open checkpoint toward the lens
const H1 = (f: number) => dolly(P(1.5, 1.7, 24), P(-0.5, 2.3, 48), pushK(f, 0, 0.0022, 0.005, 30), { fov: 46, roll: -0.035 });
// memo: the typed note on the podium table under the lamps
const M2 = (f: number) => dolly(P(px + 1.25, 1.45, TABLE_Z + 0.75), P(px + 0.95, 0.79, TABLE_Z - 0.02), pushK(f, A("memo"), 0.003, 0.006, 30), { fov: 34, roll: 0.03 });
// est: high over the railway cut and the Wall at dusk, the TV tower far off; a slow descending glide
const E3 = (f: number): Shot => {
  const u = glide((f - A("est")) / (A("press") - A("est") + 10));
  return { pos: P(-95 + 30 * u, 78 - 18 * u, -120 + 22 * u), look: P(-20 + 8 * u, 0, 40), fov: 44, roll: 0 };
};
// press: wide from the side wall: podium left, reporters right, the TV camera
const R4 = (f: number) => dolly(P(px + 3.6, 2.3, 3.6), P(px + 0.2, 1.15, -3.4), pushK(f, A("press"), 0.0018), { fov: 46 });
// yawn: a reporter in the second row, from the podium side
const Y5 = (f: number) => dolly(P(px - 1.8, 1.4, -0.3), P(px - 2.6, 1.25, 2.2), pushK(f, A("yawn"), 0.003, 0.006, 26), { fov: 36, roll: 0.035 });
// handoff: the corridor, Krenz gives Schabowski the paper; closer on "Nobody told him"
const C6a = (f: number) => dolly(P(CORR[0] + 0.15, 1.55, 3.4), P(CORR[0] - 0.05, 1.3, -0.2), pushK(f, A("handoff"), 0.0022), { fov: 46 });
const C6b = (f: number) => dolly(P(CORR[0] + 0.55, 1.6, 2.1), P(CORR[0] + 0.35, 1.55, 0.2), pushK(f, F(59) - 3, 0.0025, 0.005, 30), { fov: 36, roll: -0.035 });
// read: Schabowski and the officials at the table
const D7 = (f: number) => dolly(P(px + 1.0, 1.45, 0.6), P(px - 0.1, 1.2, SEAT_Z), pushK(f, A("read"), 0.0022, 0.005, 30), { fov: 40 });
// ask: the front row, a hand goes up
const Q8 = (f: number) => dolly(P(px + 0.4, 1.55, -2.6), P(px + 1.3, 1.6, 0.8), pushK(f, A("ask"), 0.003), { fov: 42, roll: -0.03 });
// shuffle: close on Schabowski; punch in on "immediately"
const S9a = (f: number) => dolly(P(px + 0.35, 1.32, -1.6), P(px, 1.2, SEAT_Z), pushK(f, A("shuffle"), 0.0025), { fov: 34 });
const S9b = (f: number) => dolly(P(px + 0.35, 1.32, -1.6), P(px, 1.22, SEAT_Z), pushK(f, A("shuffle"), 0.0025) * pushK(f, F(98) - 3, 0.0, 0.012, 22), { fov: 34, roll: 0.035 });
// live: past the TV camera's red light to the podium
const L10 = (f: number) => dolly(P(TVCAM[0] + 0.9, 1.75, TVCAM[2] + 1.9), P(TVCAM[0] - 1.2, 1.3, TVCAM[2] - 2.6), pushK(f, A("live"), 0.0025), { fov: 42 });
// guards: the quiet checkpoint, a guard by the booth
const G11 = (f: number) => dolly(P(1.5, 1.65, 50.5), P(6.6, 1.35, 46.9), pushK(f, A("guards"), 0.002, 0.005, 30), { fov: 42, roll: 0.03 });
// westtv: the family on the sofa, the TV set
const V12a = (f: number) => dolly(P(TVSET[0] + 0.35, TVSET[1] + 0.1, TVSET[2] + 1.45), P(TVSET[0], TVSET[1] + 0.02, TVSET[2]), pushK(f, A("westtv"), 0.003), { fov: 40 });
const V12b = (f: number) => dolly(P(LR[0] - 0.4, 1.25, LR[2] - 1.7), P(LR[0] - 0.42, 1.0, LR[2] + 1.3), pushK(f, F(121) - 3, 0.0025, 0.006, 26), { fov: 50, roll: 0.03 });
// didnt: the barrier still down, two guards
const N13 = (f: number) => dolly(P(0.6, 1.5, 55), P(0, 1.25, BAR_Z), pushK(f, A("didnt"), 0.0035), { fov: 42 });
// check: people walking down Bornholmer Strasse toward the checkpoint
const K14 = (f: number) => dolly(P(1.4, 1.75, 64), P(-0.3, 1.5, 76), pushK(f, A("check"), 0.0025), { fov: 44, roll: -0.03 });
// crowd: over the barrier into the packed crowd
const W15 = (f: number) => dolly(P(5.5, 3.2, 39.5), P(-0.5, 1.6, 53), pushK(f, A("crowd"), 0.002, 0.005, 30), { fov: 46 });
// jaeger: at the booth with the phone
const J16 = (f: number) => dolly(P(6.1, 1.65, 44.0), P(7.7, 1.55, 46.9), pushK(f, A("jaeger"), 0.0028, 0.005, 30), { fov: 38, roll: 0.035 });
// stamp: the booth window, then the passport close up
const S17a = (f: number) => dolly(P(5.0, 1.75, 45.6), P(6.6, 1.3, 48.9), pushK(f, A("stamp"), 0.0025), { fov: 40 });
const S17b = (f: number) => dolly(P(6.45, 1.6, BOOTH[2] - 0.12), P(7.12, 1.03, BOOTH[2]), pushK(f, F(162) - 3, 0.003, 0.006, 26), { fov: 34, roll: -0.03 });
// open: from the bridge side at the barrier; it swings up on "opened"
const O18 = (f: number) => dolly(P(-3.4, 1.8, 35.5), P(0.5, 1.7, 47), pushK(f, A("open"), 0.0022, 0.005, 30), { fov: 46, roll: 0.03 });
// end: crane up and back over the bridge as the crowd crosses to the West
const CRANE: V3[] = [P(14, 14, -18), P(34, 34, -70), P(0, 1, 10)];
const E19 = (f: number): Shot => {
  const f0 = A("end"), s = glide((f - f0) / Math.max(30, TOTAL - f0 - 4)), r = 1 - s, a = P(9, 3.2, -10), [C, B, L] = CRANE, l0 = P(0, 2, 20);
  return { pos: [0, 1, 2].map((i) => r * r * a[i] + 2 * s * r * C[i] + s * s * B[i]) as V3,
    look: [0, 1, 2].map((i) => l0[i] + (L[i] - l0[i]) * s) as V3, fov: 46 - 4 * s, roll: 0 };
};

const CAMS: Record<number, Key[]> = {
  [SID.hook]: [{ f: 0, s: H1 }],
  [SID.memo]: [{ f: A("memo"), s: M2 }],
  [SID.est]: [{ f: A("est"), s: E3 }],
  [SID.press]: [{ f: A("press"), s: R4 }],
  [SID.yawn]: [{ f: A("yawn"), s: Y5 }],
  [SID.handoff]: [{ f: A("handoff"), s: C6a }, { f: F(59) - 3, cut: true, s: C6b }],
  [SID.read]: [{ f: A("read"), s: D7 }],
  [SID.ask]: [{ f: A("ask"), s: Q8 }],
  [SID.shuffle]: [{ f: A("shuffle"), s: S9a }, { f: F(98) - 3, cut: true, s: S9b }],
  [SID.live]: [{ f: A("live"), s: L10 }],
  [SID.guards]: [{ f: A("guards"), s: G11 }],
  [SID.westtv]: [{ f: A("westtv"), s: V12a }, { f: F(121) - 3, cut: true, s: V12b }],
  [SID.didnt]: [{ f: A("didnt"), s: N13 }],
  [SID.check]: [{ f: A("check"), s: K14 }],
  [SID.crowd]: [{ f: A("crowd"), s: W15 }],
  [SID.jaeger]: [{ f: A("jaeger"), s: J16 }],
  [SID.stamp]: [{ f: A("stamp"), s: S17a }, { f: F(162) - 3, cut: true, s: S17b }],
  [SID.open]: [{ f: A("open"), s: O18 }],
  [SID.end]: [{ f: A("end"), s: E19 }],
};

// impact kicks (time, strength): "immediately", the stamp, the barrier going up
const KICKS: [number, number][] = [[W(98) - 0.03, 0.7], [W(162) + 0.05, 0.6], [T_OPEN + 0.25, 0.9]];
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
  { f: 0, cInf: 6, focus: () => [0, 1.6, 33] },
  { f: A("memo"), cInf: 14 },
  { f: A("est"), cInf: 0 },
  { f: A("press"), cInf: 6, focus: () => [px, 1.2, SEAT_Z] },
  { f: A("yawn"), cInf: 13, focus: () => [px - 2.6, 1.3, 2.2] },
  { f: A("handoff"), cInf: 10, focus: () => [CORR[0], 1.5, -0.2] },
  { f: F(59) - 3, cInf: 13, focus: () => [CORR[0] + 0.35, 1.6, 0.2] },
  { f: A("read"), cInf: 11, focus: () => [px, 1.3, SEAT_Z] },
  { f: A("ask"), cInf: 12, focus: () => [px + 1.35, 1.3, 0.9] },
  { f: A("shuffle"), cInf: 14, focus: () => [px, 1.25, SEAT_Z] },
  { f: A("live"), cInf: 10, focus: () => [TVCAM[0], 1.5, TVCAM[2]] },
  { f: A("guards"), cInf: 9, focus: () => [6.6, 1.4, 46.9] },
  { f: A("westtv"), cInf: 12, focus: () => [TVSET[0], TVSET[1], TVSET[2]] },
  { f: F(121) - 3, cInf: 10, focus: () => [LR[0] - 0.42, 1.1, LR[2] + 1.25] },
  { f: A("didnt"), cInf: 8, focus: () => [0, 1.3, BAR_Z + 1] },
  { f: A("check"), cInf: 8, focus: () => [0, 1.6, 70] },
  { f: A("crowd"), cInf: 5, focus: () => [0, 1.6, 49] },
  { f: A("jaeger"), cInf: 13, focus: () => [7.6, 1.6, 46.8] },
  { f: A("stamp"), cInf: 11, focus: () => [6.6, 1.4, 48.9] },
  { f: F(162) - 3, cInf: 14 },
  { f: A("open"), cInf: 6, focus: () => [0, 1.6, BAR_Z + 1] },
  { f: A("end"), cInf: 4, focus: () => [0, 1.6, 10] },
  { f: A("end") + 40, dur: 40, cInf: 0 },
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
