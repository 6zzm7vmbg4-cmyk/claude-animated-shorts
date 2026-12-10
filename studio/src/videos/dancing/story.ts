// Timeline of the dancing-plague short (Strasbourg, 1518): every shot, camera key, kick and reaction is tied to a WORD
// of the voice-over (words.json, [{w, s, e}] in seconds), so a new voice only means a new words.json.
// The world: the horse market square (origin) ringed by timber-framed houses, the town hall on its north side, the
// cathedral beyond it; Frau Troffea's lane runs east out of the square; the wooden stage stands in the square; the
// shrine of St Vitus with its rye field lies far out west of town (x ~ 500) in the hills.
// Camera grammar as in the bridge/molasses shorts: smootherstep glides, creeping push-ins, hard cuts on big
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
export const TOTAL = Math.round((VOICE_END + 2.4) * FPS);

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
export const easeOut = (u: number) => 1 - (1 - clamp01(u)) ** 4;

// ---------------- the places ----------------
export const SQ = 24; // square half-size: house fronts at |x| = 24 (x) and |z| = 22
export const SQZ = 22;
export const STAGE: V3 = [0, 0, -7]; // wooden stage centre (9 x 5 m, deck 1.1 m up)
export const STAGE_Y = 1.1;
export const HALL: V3 = [0, 0, -SQZ]; // town hall front, on the north side
export const LANE_Z = 4.2; // Troffea's lane, x 24..90, fronts at z = +-LANE_Z
export const DOOR: V3 = [41, 0, -LANE_Z]; // Frau Troffea's front door (north side of the lane)
export const CATH: V3 = [-6, 0, -92]; // cathedral west tower (spire ~95 m)
export const SHRINE: V3 = [520, 0, -34]; // chapel of St Vitus, front door
export const ROAD_Z = 6; // the road to the shrine runs along x at z = 6
export const RYE: V3 = [468, 0, 22]; // rye field corner

// ---------------- shots ----------------
export type Light = "day" | "golden";
export type Scene = "hook" | "est" | "troffea" | "join" | "doctor" | "council" | "stage" | "advert" | "collapse" | "ban" | "cart"
  | "over" | "ergot" | "mind" | "mpi" | "band";
export type ShotDef = { id: number; a: number; b: number; light: Light; set: Scene };
const cutAt = (i: number) => WF(i) - 3;
const CUTS: [Scene, number][] = [
  ["hook", 0], ["est", 13], ["troffea", 23], ["join", 37], ["doctor", 49], ["council", 54], ["stage", 59], ["advert", 73],
  ["collapse", 81], ["ban", 99], ["cart", 105], ["over", 115], ["ergot", 120], ["mind", 142], ["mpi", 172], ["band", 178],
];
const LIGHT: Record<Scene, Light> = {
  hook: "day", est: "day", troffea: "day", join: "day", doctor: "day", council: "day", stage: "day", advert: "day",
  collapse: "golden", ban: "day", cart: "golden", over: "golden", ergot: "day", mind: "golden", mpi: "golden", band: "day",
};
export const SHOTS: ShotDef[] = CUTS.map(([set, wi], k) => ({
  id: k + 1, a: k === 0 ? 0 : cutAt(wi), b: k + 1 < CUTS.length ? cutAt(CUTS[k + 1][1]) : TOTAL, light: LIGHT[set], set,
}));
export const SID: Record<Scene, number> = Object.fromEntries(SHOTS.map((s) => [s.set, s.id])) as Record<Scene, number>;
export const XFADE: Record<number, number> = { [SID.collapse]: 10, [SID.ban]: 8, [SID.cart]: 10, [SID.ergot]: 8, [SID.mind]: 10, [SID.band]: 10 };
export const FLASH_AT = SHOTS[1].a;

export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];
export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (const s of SHOTS) {
    const x = XFADE[s.id];
    if (x && f >= s.a - x / 2 && f < s.a + x / 2) return [{ id: s.id - 1, alpha: 1 }, { id: s.id, alpha: (f - (s.a - x / 2) + 1) / (x + 1) }];
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};

// ---------------- story beats ----------------
/** Troffea steps out of her door on "steps" and starts dancing on "dance" */
export const T_OUT = W(25) - 0.1, T_DANCE = W(32) - 0.07;
/** the cart on the road to the shrine (x along the road) */
export const cartX = (t: number) => 452 + 2.2 * (t - W(105));
/** yawns ripple along the row of six on "yawn" */
export const yawnAt = (k: number) => W(168) - 0.35 + 0.22 * k;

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
const S0 = (s: Scene) => SHOTS[SID[s] - 1].a;
const F = WF;

// 1 hook: low in the crowd of dancers, the cathedral spire behind; closer on "made people dance"
const H1a = (f: number) => dolly([4, 1.7, 21], [-1, 5.5, -12], pushK(f, 0, 0.0025), { fov: 46 });
const H1b = (f: number) => dolly([5.2, 1.5, 9.6], [1.2, 1.7, 2.4], pushK(f, F(9) - 3, 0.0022, 0.006, 30), { fov: 42, roll: 0.035 });
// 2 est: aerial over the roofs to the square and the cathedral
const E2a = (f: number) => zoom([78, 52, 74], [0, 4, -16], 44, pushK(f, S0("est"), 0.0018));
// 3 troffea: the lane; she steps out of her door; closer on "can't stop"
const T3a = (f: number) => dolly([49, 1.65, 2.6], [41, 1.6, -2.6], pushK(f, S0("troffea"), 0.0022), { fov: 42 });
const T3b = (f: number) => dolly([43.2, 1.55, 1.2], [41, 1.45, -2.0], pushK(f, F(33) - 3, 0.002, 0.006, 30), { fov: 38, roll: -0.035 });
// 4 join: down the lane, a few dancers; then the square full of them on "By August"
const J4a = (f: number) => dolly([58, 2.1, 2.2], [41, 1.6, -1.2], pushK(f, S0("join"), 0.0022), { fov: 42 });
const J4b = (f: number) => zoom([34, 15, 30], [0, 0.5, -2], 46, pushK(f, F(44) - 3, 0.0018, 0.004, 30));
// 5 doctor: the physician in front of the dancers
const D5a = (f: number) => dolly([8.6, 1.65, 13.2], [5, 1.55, 8.2], pushK(f, S0("doctor"), 0.0025, 0.006, 26), { fov: 40 });
// 6 council: the councillors on the town hall steps
const C6a = (f: number) => dolly([3.4, 1.45, -11.2], [0, 2.35, -19.4], pushK(f, S0("council"), 0.0022, 0.006, 28), { fov: 40, roll: 0.03 });
// 7 stage: the stage being played on; closer on the musicians on "hired musicians"
const G7a = (f: number) => dolly([11, 3.2, 9], [0, 1.8, -6], pushK(f, S0("stage"), 0.0018), { fov: 44 });
const G7b = (f: number) => dolly([4.2, 2.5, 1.0], [0.2, 2.5, -7.2], pushK(f, F(67) - 3, 0.0022, 0.005, 30), { fov: 40, roll: -0.03 });
// 8 advert: high over the square, people streaming in from the lane
const A8a = (f: number) => zoom([-22, 12, 27], [6, 0.5, -3], 46, pushK(f, S0("advert"), 0.0015, 0.004, 30));
// 9 collapse (evening): low over the cobbles, the collapsed dancers in front
const K9a = (f: number) => dolly([7.5, 1.05, 10.5], [1, 0.75, 2.6], pushK(f, S0("collapse"), 0.0018), { fov: 40 });
const K9b = (f: number) => dolly([-6, 4.2, 14], [0, 1.0, 1], pushK(f, F(89) - 3, 0.0016), { fov: 42, roll: 0.025 });
// 10 ban: the empty stage, musicians walking off, the decree
const B10a = (f: number) => dolly([7, 1.8, 6.5], [0, 1.7, -5.5], pushK(f, S0("ban"), 0.0022, 0.005, 28), { fov: 42 });
// 11 cart: tracking the cart on the road; then the chapel in the hills on "shrine"
const R11a = (f: number): Shot => { const x = cartX(T(f)); return { pos: [x + 7.5, 2.6, ROAD_Z + 11.5], look: [x - 1.6, 1.1, ROAD_Z - 0.2], fov: 40 }; };
const R11b = (f: number) => zoom([488, 4.0, 16], [SHRINE[0], 5.5, SHRINE[2]], 44, pushK(f, F(111) - 3, 0.0018));
// 12 over: in front of the chapel, the dancers at rest
const O12a = (f: number) => dolly([SHRINE[0] + 5, 2.2, SHRINE[2] + 19], [SHRINE[0], 2.6, SHRINE[2] + 3], pushK(f, S0("over"), 0.0022), { fov: 42 });
// 13 ergot: the rye ear close up; then the peasant who can't get up
const E13a = (f: number) => dolly([RYE[0] - 1.2, 1.25, RYE[2] + 1.9], [RYE[0] - 0.2, 1.05, RYE[2] - 0.4], pushK(f, S0("ergot"), 0.002, 0.005, 26), { fov: 34 });
const E13b = (f: number) => dolly([RYE[0] - 5.4, 1.4, RYE[2] + 5.6], [RYE[0] - 7.4, 0.85, RYE[2] + 1.0], pushK(f, F(129) - 3, 0.0022, 0.005, 28), { fov: 40, roll: 0.03 });
// 14 mind (evening): the hungry square; then the row of six on "fear spread like a yawn"
const M14a = (f: number) => dolly([-9, 2.0, 15], [-3, 1.6, 6.5], pushK(f, S0("mind"), 0.002), { fov: 42 });
const M14b = (f: number) => dolly([-9.3, 1.65, 15.2], [-9.3, 1.5, 6.4], pushK(f, F(164) - 3, 0.0022, 0.005, 26), { fov: 44 });
// 15 mpi: high wide of the dancing square at dusk
const P15a = (f: number) => zoom([26, 20, 32], [0, 1, -4], 46, pushK(f, S0("mpi"), 0.0016));
// 16 band: the band plays on, crane up and away over the roofs at the end
const N16a = (f: number) => dolly([6.5, 2.4, 5.5], [0, 2.4, -6.5], pushK(f, S0("band"), 0.0022, 0.006, 30), { fov: 42 });
const CRANE: V3[] = [[22, 12, 22], [40, 34, 48], [0, 4, -12]];
const N16b = (f: number): Shot => {
  const f0 = F(190) - 3, a = N16a(f0), s = glide((f - f0) / Math.max(30, TOTAL - f0 - 4)), r = 1 - s, [C, B, L] = CRANE;
  return { pos: [0, 1, 2].map((i) => r * r * a.pos[i] + 2 * s * r * C[i] + s * s * B[i]) as V3,
    look: [0, 1, 2].map((i) => a.look[i] + (L[i] - a.look[i]) * s) as V3, fov: (a.fov ?? 42) + (46 - (a.fov ?? 42)) * s, roll: 0 };
};

const CAMS: Record<number, Key[]> = {
  [SID.hook]: [{ f: 0, s: H1a }, { f: F(9) - 3, cut: true, s: H1b }],
  [SID.est]: [{ f: S0("est"), s: E2a }],
  [SID.troffea]: [{ f: S0("troffea"), s: T3a }, { f: F(33) - 3, cut: true, s: T3b }],
  [SID.join]: [{ f: S0("join"), s: J4a }, { f: F(44) - 3, cut: true, s: J4b }],
  [SID.doctor]: [{ f: S0("doctor"), s: D5a }],
  [SID.council]: [{ f: S0("council"), s: C6a }],
  [SID.stage]: [{ f: S0("stage"), s: G7a }, { f: F(67) - 3, cut: true, s: G7b }],
  [SID.advert]: [{ f: S0("advert"), s: A8a }],
  [SID.collapse]: [{ f: S0("collapse"), s: K9a }, { f: F(89) - 3, cut: true, s: K9b }],
  [SID.ban]: [{ f: S0("ban"), s: B10a }],
  [SID.cart]: [{ f: S0("cart"), s: R11a }, { f: F(111) - 3, cut: true, s: R11b }],
  [SID.over]: [{ f: S0("over"), s: O12a }],
  [SID.ergot]: [{ f: S0("ergot"), s: E13a }, { f: F(129) - 3, cut: true, s: E13b }],
  [SID.mind]: [{ f: S0("mind"), s: M14a }, { f: F(164) - 3, cut: true, s: M14b }],
  [SID.mpi]: [{ f: S0("mpi"), s: P15a }],
  [SID.band]: [{ f: S0("band"), s: N16a }, { f: F(190) - 3, cut: true, s: N16b }],
};

// impact kicks (time, strength): the doctor's verdict, the council's "more dancing", the drum hits, the decree
const KICKS: [number, number][] = [[W(52), 0.5], [W(57), 0.6], [W(67), 0.4], [W(102), 0.6], [W(191), 0.5]];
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

/** lens position at the start of the camera key active at frame f (stable per key: used to keep crowds off the lens) */
export const keyPos = (id: number, f: number): V3 => {
  let k0 = CAMS[id][0].f;
  for (const k of CAMS[id]) if (f >= k.f && k.cut) k0 = k.f;
  return camAt(id, Math.max(k0, SHOTS[id - 1].a)).pos;
};

// ---------------- lens ----------------
export type Dof = { f: number; dur?: number; cInf: number; focus?: (f: number) => V3 };
export const DOF: Dof[] = [
  { f: 0, cInf: 6, focus: () => [0, 1.6, 6] },
  { f: F(9) - 3, cInf: 12, focus: () => [1.2, 1.6, 2.4] },
  { f: S0("est"), cInf: 0 },
  { f: S0("troffea"), cInf: 10, focus: () => [41, 1.6, -2.4] },
  { f: F(33) - 3, cInf: 14, focus: () => [41, 1.6, -2.0] },
  { f: S0("join"), cInf: 9, focus: () => [43, 1.6, -1] },
  { f: F(44) - 3, cInf: 0 },
  { f: S0("doctor"), cInf: 12, focus: () => [5, 1.6, 8.2] },
  { f: S0("council"), cInf: 12, focus: () => [0, 2.2, -19.4] },
  { f: S0("stage"), cInf: 7, focus: () => [0, 2.6, -6.5] },
  { f: F(67) - 3, cInf: 11, focus: () => [0, 2.6, -7] },
  { f: S0("advert"), cInf: 0 },
  { f: S0("collapse"), cInf: 11, focus: () => [1.5, 0.6, 4] },
  { f: F(89) - 3, cInf: 5, focus: () => [0, 1.0, 1] },
  { f: S0("ban"), cInf: 10, focus: () => [0, 1.7, -5.5] },
  { f: S0("cart"), cInf: 8 },
  { f: F(111) - 3, cInf: 0 },
  { f: S0("over"), cInf: 10, focus: () => [SHRINE[0], 1.6, SHRINE[2] + 4.5] },
  { f: S0("ergot"), cInf: 15, focus: () => [RYE[0] - 0.25, 1.05, RYE[2] - 0.2] },
  { f: F(129) - 3, cInf: 11, focus: () => [RYE[0] - 7.4, 0.9, RYE[2] + 1.2] },
  { f: S0("mind"), cInf: 10, focus: () => [-3, 1.6, 6.5] },
  { f: F(164) - 3, cInf: 11, focus: () => [-9.3, 1.6, 6.6] },
  { f: S0("mpi"), cInf: 0 },
  { f: S0("band"), cInf: 10, focus: () => [0, 2.5, -6.5] },
  { f: F(190) - 3, dur: 30, cInf: 0 },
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
  // the lane: a market stall at the frame edge
  { a: S0("troffea"), b: F(33) - 3, kit: "stall-red", pos: [50.5, 0, 0.6], s: 2.6, yaw: -0.9 },
  // the chapel: a bush in the corner
  { a: S0("over"), b: SHOTS[SID.over - 1].b, kit: "plant_bushDetailed", pos: [SHRINE[0] + 5.2, 0, SHRINE[2] + 9.2], s: 1.0, yaw: 0.4 },
];
