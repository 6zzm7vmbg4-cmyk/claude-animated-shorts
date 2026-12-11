// Timeline of the Cologne crane short ("The Crane That Waited 400 Years"): every shot, camera key, kick and reaction
// is tied to a WORD of the voice-over (words.json, [{w, s, e}] in seconds), so a new voice only means a new words.json.
// One world (world.ts) holds the cathedral in every state it passes through: 1248 (choir footings), the tower climbing,
// the 1473-1842 stump with the crane on top, the 1816 jib episode, the 1842 restart, the 1868 dismantling and the
// finished 1880 cathedral. Each shot picks a state (META) and the world poses itself from it.
// Camera grammar as in the bridge short: smootherstep glides, creeping push-ins, hard cuts on big reframes,
// 7-frame flip kicks on impacts.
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
export const TOTAL = Math.round((VOICE_END + 2.2) * FPS);

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
export const easeOut = (u: number) => 1 - (1 - clamp01(u)) ** 4;

// ---------------- the place (metres; x east, z south, y up) ----------------
// west facade on x = 0, the two towers x 0..24, nave x 24..100, choir x 100..142 with the apse; Domplatz to the west,
// the Rhine to the east (x > 185)
export const ST: V3 = [12, 0, 19];     // south tower centre (footprint 22 x 22)
export const NT: V3 = [12, 0, -19];    // north tower centre
export const TW = 22;                  // tower footprint
export const TOP = 56;                 // the medieval stump: belfry level, ~56 m
export const SPIRE = 157;              // the finished towers
export const CR: V3 = [ST[0], TOP, ST[2]]; // crane foot (centre of the stump's top)
export const RIVER_X = 185, WATER_Y = -3;
export const BENCH: V3 = [-58, 0, 52];
export const ATTIC: V3 = [-420, 0, -260];
export const PARIS: V3 = [-420, 0, -320];
export const JIB_GROUND: V3 = [-14, 0, 31]; // where the lowered 1816 jib lies in the square

// ---------------- shots ----------------
export type Light = "day" | "golden";
export type Crane = "none" | "work" | "idle" | "rotten" | "lower" | "down" | "new" | "dismantle" | "gone";
export type Scene = "hook" | "found" | "climb" | "stop" | "stuck" | "years1" | "years2" | "inspect" | "jibdown" | "lucky" | "furious" | "newjib"
  | "bookmark" | "attic" | "paris" | "restart" | "dismantle" | "souvenir" | "done" | "tallest" | "four" | "end";
/** cathedral state: choir build-up 0..1, tower height (m), nave (low = provisional roof), finished spires, scaffolds */
export type Build = { choir: number; tower: number | ((t: number) => number); north: number; nave: "none" | "low" | "full"; spires: boolean; scaffold: boolean };
export type ShotDef = { id: number; a: number; b: number; light: Light; set: Scene; crane: Crane; build: Build; winter?: boolean };

const cutAt = (i: number) => WF(i) - 3;
const CUTS: [Scene, number][] = [
  ["hook", 0], ["found", 19], ["climb", 34], ["stop", 48], ["stuck", 54], ["years1", 65], ["years2", 68], ["inspect", 71], ["jibdown", 82],
  ["lucky", 86], ["furious", 90], ["newjib", 96], ["bookmark", 111], ["attic", 122], ["paris", 133], ["restart", 138], ["dismantle", 145],
  ["souvenir", 153], ["done", 158], ["tallest", 171], ["four", 177], ["end", 180],
];
const MED: Build = { choir: 1, tower: TOP, north: 7, nave: "low", spires: false, scaffold: false };
const FIN: Build = { choir: 1, tower: SPIRE, north: SPIRE, nave: "full", spires: true, scaffold: false };
/** the south tower climbs during the "climb" shot: 34 m -> 56 m between "climbs" and "stones up" */
const climbH = (t: number) => 34 + (TOP - 34) * smooth((t - W(36)) / (W(47) - W(36)));
const META: Record<Scene, { light: Light; crane: Crane; build: Build; winter?: boolean }> = {
  hook: { light: "golden", crane: "idle", build: MED },
  found: { light: "day", crane: "none", build: { choir: 0.12, tower: 0, north: 0, nave: "none", spires: false, scaffold: false } },
  climb: { light: "day", crane: "work", build: { ...MED, tower: climbH, north: 2 } },
  stop: { light: "golden", crane: "work", build: MED },
  stuck: { light: "day", crane: "idle", build: MED },
  years1: { light: "day", crane: "idle", build: MED },
  years2: { light: "golden", crane: "idle", build: MED, winter: true },
  inspect: { light: "day", crane: "rotten", build: MED },
  jibdown: { light: "day", crane: "lower", build: MED },
  lucky: { light: "day", crane: "down", build: MED },
  furious: { light: "day", crane: "down", build: MED },
  newjib: { light: "day", crane: "new", build: MED },
  bookmark: { light: "golden", crane: "new", build: MED },
  attic: { light: "day", crane: "new", build: MED },
  paris: { light: "day", crane: "new", build: MED },
  restart: { light: "day", crane: "new", build: { ...MED, scaffold: true } },
  dismantle: { light: "day", crane: "dismantle", build: { ...MED, scaffold: true, nave: "full" } },
  souvenir: { light: "day", crane: "gone", build: { ...MED, scaffold: true, nave: "full" } },
  done: { light: "golden", crane: "gone", build: FIN },
  tallest: { light: "golden", crane: "gone", build: FIN },
  four: { light: "golden", crane: "gone", build: FIN },
  end: { light: "golden", crane: "gone", build: FIN },
};
export const SHOTS: ShotDef[] = CUTS.map(([set, wi], k) => ({
  id: k + 1, a: k === 0 ? 0 : cutAt(wi), b: k + 1 < CUTS.length ? cutAt(CUTS[k + 1][1]) : TOTAL, ...META[set], set,
}));
export const SID: Record<Scene, number> = Object.fromEntries(SHOTS.map((s) => [s.set, s.id])) as Record<Scene, number>;
/** crossfades (frames) at place/time changes */
export const XFADE: Record<number, number> = {
  [SID.stop]: 8, [SID.years1]: 8, [SID.years2]: 12, [SID.inspect]: 10, [SID.bookmark]: 10, [SID.attic]: 10, [SID.paris]: 10,
  [SID.restart]: 10, [SID.dismantle]: 10, [SID.done]: 14, [SID.end]: 12,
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
export const towerAt = (id: number, t: number) => { const h = SHOTS[id - 1].build.tower; return typeof h === "function" ? h(t) : h; };

// ---------------- the crane's motion ----------------
/** slew angle of the crane (radians, 0 = jib pointing +x / east). While working it swings between the square and the
 *  tower; idle it sits pointing south-west over the square (as the old views show it, jutting out over the city). */
export const IDLE_YAW = -2.45;
export const craneYaw = (id: number, t: number) => {
  const s = SHOTS[id - 1];
  if (s.crane === "work") {
    if (s.set === "stop") return IDLE_YAW + 0.5 * (1 - smooth((t - W(51)) / 1.0)); // swings to rest as the work stops
    return IDLE_YAW + 0.5 * Math.sin((t - W(34)) * 0.9);
  }
  return IDLE_YAW;
};
/** hoisted stone: 0 on the ground .. 1 at the jib tip (climb shot, rising on "swings the stones up") */
export const hoistAt = (id: number, t: number) => (SHOTS[id - 1].set === "climb" ? smooth((t - W(43) + 0.2) / 1.4) : SHOTS[id - 1].crane === "work" ? 0.55 : 0);
/** treadwheel turn (radians): turns while hoisting */
export const wheelAt = (id: number, t: number) => (SHOTS[id - 1].crane === "work" ? (SHOTS[id - 1].set === "stop" ? 2.2 * Math.min(t, W(52)) : 2.2 * t) : 0);
/** 1816: the jib pitched down toward the square on "Down comes the jib" (0 in place .. 1 lowered off the tower) */
export const jibLower = (id: number, t: number) => (SHOTS[id - 1].crane === "lower" ? smooth((t - W(82) + 0.05) / 1.25) : 0);
/** 1868: how much of the crane is still standing (1 whole .. 0 gone), piece by piece across the shot */
export const dismantleAt = (id: number, t: number) => (SHOTS[id - 1].crane === "dismantle" ? 1 - clamp01((t - W(149)) / (W(153) - W(149) - 0.2)) : 1);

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

const CRANE_LOOK: V3 = [CR[0] - 3, TOP + 6.5, CR[2] + 2];
// 1 hook (golden): across the Rhine from the Deutz side; the stump and its crane on the skyline; then the crane itself
const H1a = (f: number) => zoom([330, 62, 210], [12, 50, 16], 21, pushK(f, 0, 0.0016));
const H1b = (f: number) => dolly([44, 70, 58], CRANE_LOOK, pushK(f, F(13) - 3, 0.002, 0.006, 30), { fov: 40, roll: 0.03 });
// 2 1248 (day): the choir footings at the east end, masons and the relic shrine carried past
const B2a = (f: number) => dolly([88, 1.8, 46], [108, 2.4, 22], pushK(f, A("found"), 0.0022), { fov: 44 });
const B2b = (f: number) => dolly([96.5, 1.6, 33.5], [101.5, 1.55, 27.6], pushK(f, F(27) - 3, 0.002, 0.006, 30), { fov: 38, roll: -0.03 });
// 3 the tower climbs: from the square up at the rising stump; then close on the crane hoisting
const C3a = (f: number) => dolly([-58, 16, 74], [12, 42, 16], pushK(f, A("climb"), 0.0015), { fov: 46 });
const C3b = (f: number) => dolly([38, 60, 46], [CR[0] - 4, TOP + 3, CR[2] + 5], pushK(f, F(42) - 3, 0.002, 0.005, 30), { fov: 44, roll: -0.035 });
// 4 the work stops (golden): on the stump's top, the masons down tools and leave
const S4a = (f: number) => dolly([11.5, TOP + 2.3, 34.5], [11, TOP + 1.5, 24.5], pushK(f, A("stop"), 0.0022, 0.005, 30), { fov: 44 });
// 5 stuck at 56 m: low by the tower foot, tilting up the whole stump; then the crane holding still
const U5a = (f: number) => ({ pos: [-34, 1.7, 62] as V3, look: [10, 6 + (TOP - 2) * glide((f - A("stuck") - 4) / 40), 18] as V3, fov: 50 });
const U5b = (f: number) => dolly([-14, 50, 52], CRANE_LOOK, pushK(f, F(61) - 3, 0.002), { fov: 36, roll: 0.03 });
// 6-7 the centuries: one framing, crossfaded (day -> winter dusk)
const Y6 = (f0: number, roll: number) => (f: number) => dolly([-70, 30, 96], [12, 44, 16], pushK(f, f0, 0.0018), { fov: 40, roll });
// 8 1816: the Prussian inspector on top pokes the jib's foot; "rotten"
const I8a = (f: number) => dolly([2.4, TOP + 2.0, 32], [8, TOP + 1.6, 24.4], pushK(f, A("inspect"), 0.002), { fov: 44 });
const I8b = (f: number) => dolly([4.6, TOP + 2.0, 29.8], [8.8, TOP + 1.7, 22.4], pushK(f, F(79) - 3, 0.002, 0.006, 28), { fov: 40, roll: 0.04 });
// 9 down comes the jib: wide from the square
const J9a = (f: number) => dolly([-42, 32, 64], [-3, 32, 25], pushK(f, A("jibdown"), 0.002, 0.004, 30), { fov: 62 });
// 10 luckily: the jib lying in the square, the workers next to it
const L10a = (f: number) => dolly([-27, 1.8, 42], [-12, 1.2, 31], pushK(f, A("lucky"), 0.0025), { fov: 40 });
// 11 furious: the townspeople in the square, the stump behind them
const F11a = (f: number) => dolly([-52, 1.5, 26], [-28, 6.0, 21], pushK(f, A("furious"), 0.002, 0.006, 30), { fov: 42, roll: -0.04 });
// 12 the new jib goes up: close on the crane, then a pull-back that shows nobody at work anywhere
const N12a = (f: number) => dolly([40, 64, 48], CRANE_LOOK, pushK(f, A("newjib"), 0.002), { fov: 40 });
const N12b = (f: number) => dolly([-90, 26, 120], [30, 26, 8], pushK(f, F(103) - 3, 0.0012), { fov: 42 });
// 13 the bookmark: a reader on a bench in the square; from her book up to the crane
const BK = (f: number) => dolly([BENCH[0] - 1.3, 1.2, BENCH[2] + 3.0], [BENCH[0] + 0.1, 0.8, BENCH[2] + 0.2], pushK(f, A("bookmark"), 0.002), { fov: 34 });
const BKup = (f: number) => zoom([BENCH[0] - 3.5, 1.4, BENCH[2] + 5], [CR[0] - 2, TOP + 5, CR[2]], 26, pushK(f, F(117) - 3, 0.0015));
// 14-15 the plans: an attic in Darmstadt; a room in Paris
const AT = (f: number) => dolly([ATTIC[0] + 0.6, 1.65, ATTIC[2] + 4.4], [ATTIC[0], 1.25, ATTIC[2] + 0.2], pushK(f, A("attic"), 0.0025, 0.005, 30), { fov: 42 });
const PA = (f: number) => dolly([PARIS[0] - 0.6, 1.65, PARIS[2] + 4.4], [PARIS[0], 1.25, PARIS[2] + 0.2], pushK(f, A("paris"), 0.0025, 0.005, 30), { fov: 42, roll: 0.03 });
// 16 1842: building again, scaffolds and crowds
const R16a = (f: number) => dolly([-78, 14, 84], [20, 24, 6], pushK(f, A("restart"), 0.0018, 0.004, 30), { fov: 44 });
// 17 1868: the carpenters take the crane apart
const D17a = (f: number) => dolly([46, TOP + 17, 58], [CR[0] - 2, TOP + 3, CR[2] + 2], pushK(f, A("dismantle"), 0.0018), { fov: 40, roll: 0.03 });
// 18 souvenirs: a citizen with a piece of the crane
const SV = (f: number) => dolly([-17.8, 1.62, 44.6], [-16, 1.45, 41.2], pushK(f, A("souvenir"), 0.0025, 0.005, 26), { fov: 38 });
// 19 1880: the finished cathedral, rising from the square to the spires
const DN = (f: number) => { const u = glide((f - A("done")) / Math.max(40, A("tallest") - A("done"))); return {
  pos: [-150 + 20 * u, 18 + 40 * u, 170 - 20 * u] as V3, look: [24, 40 + 50 * u, 2] as V3, fov: 46 }; };
// 20-21 the tallest building in the world: the spire tips; "for four years"
const TL = (f: number) => dolly([-40, 146, 72], [10, 140, 0], pushK(f, A("tallest"), 0.0018, 0.004, 30), { fov: 40, roll: -0.03 });
const FY = (f: number) => dolly([-26, 150, 40], [12, 151, 18], pushK(f, A("four"), 0.003), { fov: 36, roll: 0.045 });
// 22 the bookmark comes out: the reader again, the finished towers behind her
const EN = (f: number) => {
  const f0 = A("end"), u = glide((f - f0 - 16) / 56);
  const a: V3 = [BENCH[0] - 1.9, 1.25, BENCH[2] + 3.2], b: V3 = [BENCH[0] - 9, 2.0, BENCH[2] + 13];
  const la: V3 = [BENCH[0] + 0.2, 1.0, BENCH[2]], lb: V3 = [12, 70, 4];
  return { pos: a.map((v, i) => v + (b[i] - v) * u) as V3, look: la.map((v, i) => v + (lb[i] - v) * u) as V3, fov: 38 + 10 * u };
};

const CAMS: Record<number, Key[]> = {
  [SID.hook]: [{ f: 0, s: H1a }, { f: F(13) - 3, cut: true, s: H1b }],
  [SID.found]: [{ f: A("found"), s: B2a }, { f: F(27) - 3, cut: true, s: B2b }],
  [SID.climb]: [{ f: A("climb"), s: C3a }, { f: F(42) - 3, cut: true, s: C3b }],
  [SID.stop]: [{ f: A("stop"), s: S4a }],
  [SID.stuck]: [{ f: A("stuck"), s: U5a }, { f: F(61) - 3, cut: true, s: U5b }],
  [SID.years1]: [{ f: A("years1"), s: Y6(A("years1"), 0) }],
  [SID.years2]: [{ f: A("years1"), s: Y6(A("years1"), 0) }],
  [SID.inspect]: [{ f: A("inspect"), s: I8a }, { f: F(79) - 3, cut: true, s: I8b }],
  [SID.jibdown]: [{ f: A("jibdown"), s: J9a }],
  [SID.lucky]: [{ f: A("lucky"), s: L10a }],
  [SID.furious]: [{ f: A("furious"), s: F11a }],
  [SID.newjib]: [{ f: A("newjib"), s: N12a }, { f: F(103) - 3, cut: true, s: N12b }],
  [SID.bookmark]: [{ f: A("bookmark"), s: BK }, { f: F(117) - 3, dur: 26, s: BKup }],
  [SID.attic]: [{ f: A("attic"), s: AT }],
  [SID.paris]: [{ f: A("paris"), s: PA }],
  [SID.restart]: [{ f: A("restart"), s: R16a }],
  [SID.dismantle]: [{ f: A("dismantle"), s: D17a }],
  [SID.souvenir]: [{ f: A("souvenir"), s: SV }],
  [SID.done]: [{ f: A("done"), s: DN }],
  [SID.tallest]: [{ f: A("tallest"), s: TL }],
  [SID.four]: [{ f: A("four"), s: FY }],
  [SID.end]: [{ f: A("end"), s: EN }],
};

// impact kicks (time, strength): the crane's last stone, the poke at the rotten wood, the jib landing, the halves meeting
export const JIB_LAND = W(82) + 1.2;
const KICKS: [number, number][] = [[W(47), 0.4], [W(81) - 2 / FPS, 0.6], [JIB_LAND, 0.9], [W(95), 0.5], [W(137) - 2 / FPS, 0.4]];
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
  { f: 0, cInf: 0 }, // the skyline
  { f: F(13) - 3, cInf: 10 }, // the crane close-up (focus = look)
  { f: A("found"), cInf: 8, focus: () => [104, 1.6, 27] },
  { f: F(27) - 3, cInf: 13, focus: () => [101.5, 1.55, 27.6] },
  { f: A("climb"), cInf: 0 },
  { f: F(42) - 3, cInf: 9 },
  { f: A("stop"), cInf: 10, focus: () => [12, TOP + 1.6, 25] },
  { f: A("stuck"), cInf: 0 },
  { f: F(61) - 3, cInf: 8 },
  { f: A("years1"), cInf: 0 },
  { f: A("inspect"), cInf: 11, focus: () => [8.0, TOP + 1.6, 25.0] },
  { f: F(79) - 3, cInf: 13, focus: () => [8.6, TOP + 1.6, 23.2] },
  { f: A("jibdown"), cInf: 0 },
  { f: A("lucky"), cInf: 9, focus: () => [-16, 1.5, 34] },
  { f: A("furious"), cInf: 9, focus: () => [-34, 1.6, 22] },
  { f: A("newjib"), cInf: 8 },
  { f: F(103) - 3, cInf: 0 },
  { f: A("bookmark"), cInf: 15, focus: () => [BENCH[0] + 0.15, 0.95, BENCH[2] + 0.1] },
  { f: F(117) - 3, dur: 24, cInf: 0 },
  { f: A("attic"), cInf: 12, focus: () => [ATTIC[0], 1.4, ATTIC[2] + 0.9] },
  { f: A("paris"), cInf: 12, focus: () => [PARIS[0], 1.4, PARIS[2] + 0.9] },
  { f: A("restart"), cInf: 0 },
  { f: A("dismantle"), cInf: 8 },
  { f: A("souvenir"), cInf: 14, focus: () => [-16, 1.45, 41.2] },
  { f: A("done"), cInf: 0 },
  { f: A("end"), cInf: 12, focus: () => [BENCH[0], 1.1, BENCH[2]] },
  { f: A("end") + 30, dur: 40, cInf: 3 },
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
  // the square: a market stall at the frame edge while the townspeople shout
  { a: A("furious"), b: A("newjib"), kit: "stall-red", pos: [-50, 0, 33], s: 2.6, yaw: 0.9 },
  // the reader's bench: a bush at the corner
  { a: A("end"), b: TOTAL, kit: "plant_bushDetailed", pos: [BENCH[0] - 4.2, 0, BENCH[2] + 3.6], s: 1.1, yaw: 0.4 },
];
