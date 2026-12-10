// Timeline of the Tuffi short ("The Elephant Who Took the Express Exit"): every shot, camera key, kick and reaction is
// tied to a WORD of the voice-over (words.json, [{w, s, e}] in seconds), so a new voice only means a new words.json.
// Story physics: the Schwebebahn car leaves Alter Markt station (x = -70) on "sway", runs east along the river at
// ~8 m/s and sways more and more; Tuffi bursts through the south wall on "crashed" (TC), hangs in the air for a beat
// (cartoon), drops ten metres and lands in the mud bar on "Wupper" (TL). Camera grammar as in the bridge short:
// smootherstep glides, creeping push-ins, hard cuts on big reframes, 7-frame flip kicks on impacts.
import WORDS from "./words.json";

export const FPS = 30;
export type V3 = [number, number, number];
export const D0 = 3.2; // quay / street level (the river runs below it, between stone walls)

type Word = { w: string; s: number; e: number };
const WD = WORDS as Word[];
/** onset of word i in seconds, and its frame */
export const W = (i: number) => WD[Math.max(0, Math.min(i, WD.length - 1))].s;
export const WE = (i: number) => WD[Math.max(0, Math.min(i, WD.length - 1))].e;
export const WF = (i: number) => Math.round(W(i) * FPS);
export const VOICE_END = WD[WD.length - 1].e;
export const TOTAL = Math.round((VOICE_END + 2.6) * FPS);

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
export const easeOut = (u: number) => 1 - (1 - clamp01(u)) ** 4;

// ---------------- the place ----------------
export const WATER_Y = 0; // the Wupper
export const RIVER_Z = 11; // river walls at z = +-11, quay streets beyond, house fronts at z = +-21
export const FRONT_Z = 21;
export const RAIL_Y = 16.6; // underside of the track girder (the car hangs below it)
export const CAR_Y = 10.0; // car floor: ten metres above the water
export const CAR_L = 12, CAR_W = 2.3, CAR_H = 2.6;
export const FRAMES_X = Array.from({ length: 17 }, (_, k) => -225 + 30 * k); // A-frame supports every 30 m (x = +-15 around the fall)
export const STATION_X = -70; // Alter Markt station
export const MUD: V3 = [5.0, 0.06, -5.2]; // the soft mud bar where she lands
export const WAGON: V3 = [-60.2, D0, 18.6]; // circus wagon on the north quay
export const DESK: V3 = [-64.5, D0, 15.0]; // the city official's desk at the station stairs
export const PHOTO_T: V3 = [-24, D0, 16.0]; // table with the montage print
export const MATT: V3 = [-6, D0, 16.2]; // the mattress
export const TENT: V3 = [70, D0, -26]; // circus tent on the south quay (the later years)
export const CRATE: V3 = [-31.5, D0, 19.6]; // milk crate on a doorstep

// ---------------- the ride ----------------
export const TD = W(67) - 0.3; // car leaves the station
export const TC = W(91) - 0.05; // she crashes through the side wall
export const TL = W(103) - 0.04; // she lands in the mud
export const TDROP = W(99) - 0.12; // end of the cartoon hang: the drop starts
const V_RUN = 70 / (TC - TD - 0.9); // cruise speed so the car is at x = 0 on "crashed"
/** car position along the track (story time) */
export const carX = (t: number) => {
  if (t <= TD) return STATION_X;
  const u = t - TD;
  if (u < 1.8) return STATION_X + V_RUN * (u * u) / 3.6; // accelerate over 1.8 s
  const x1 = STATION_X + V_RUN * 0.9, tb = TC + 0.6 - TD; // brakes 0.6 s after the crash, stops over 2.4 s
  if (u < tb) return x1 + V_RUN * (u - 1.8);
  const xb = x1 + V_RUN * (tb - 1.8), k = Math.min(1, (u - tb) / 2.4);
  return xb + V_RUN * 2.4 * (k - k * k / 2);
};
export const CAR_STOP_X = carX(TC + 10);
/** roll of the car about the rail (radians, + tips the floor toward +z): sways after leaving, more when she panics */
export const carRoll = (t: number) => {
  if (t <= TD) return 0;
  const u = t - TD;
  const a = 0.035 * smooth(u / 2.5) + 0.06 * smooth((t - W(78)) / 0.6) * (1 - smooth((t - TC - 0.5) / 3)) + 0.05 * Math.exp(-Math.max(0, t - TC) / 0.8) * (t > TC ? 1 : 0);
  return a * Math.sin((u / 2.1) * Math.PI * 2) * (t > TC + 6 ? Math.exp(-(t - TC - 6) / 2) : 1);
};
/** car-local point (x along, y up from the floor, z across) -> world, with the sway about the rail */
export const carToWorld = (t: number, p: V3): V3 => {
  const r = carRoll(t), x = carX(t), dy = CAR_Y + p[1] - RAIL_Y, c = Math.cos(r), s = Math.sin(r);
  return [x + p[0], RAIL_Y + dy * c - p[2] * s, p[2] * c + dy * s];
};
/** where Tuffi is inside the car (local x) and how she moves: calm, trotting nervously, running, then out */
export const tuffiLocalX = (t: number) => {
  if (t < W(80)) return -1.0 + 0.25 * smooth((t - W(72)) / 1.5);
  if (t < TC) { const u = t - W(80); return -0.75 + 1.1 * Math.sin(u * 2.4) * smooth(u / 0.4); }
  return -0.75 + 1.1 * Math.sin((TC - W(80)) * 2.4);
};
/** Tuffi's flight: out through the wall, a cartoon hang, then the drop into the mud (world coords) */
const EXIT = () => { const lx = tuffiLocalX(TC); return carToWorld(TC, [lx, 0, -CAR_W / 2]); };
export const tuffiFall = (t: number): { p: V3; roll: number; phase: "car" | "out" | "hang" | "drop" | "mud" } => {
  const e = EXIT();
  if (t < TC) return { p: carToWorld(t, [tuffiLocalX(t), 0, 0]), roll: 0, phase: "car" };
  const lx = e[0], x0 = lx;
  const xAt = (tt: number) => x0 + (MUD[0] - x0) * smooth((tt - TC) / (TL - TC));
  if (t < TC + 0.35) { const u = (t - TC) / 0.35; return { p: [xAt(t), e[1] + 0.25 * Math.sin(Math.PI * u), e[2] - 1.6 * easeOut(u)], roll: -0.15 * u, phase: "out" }; }
  if (t < TDROP) return { p: [xAt(t), e[1] + 0.25 * Math.sin(Math.min(1, (t - TC) / 0.35) * Math.PI) + 0.06 * Math.sin((t - TC) * 9), e[2] - 1.6], roll: -0.15, phase: "hang" };
  if (t < TL) {
    const u = (t - TDROP) / (TL - TDROP), y0 = e[1];
    return { p: [xAt(t), y0 + (MUD[1] - y0) * u * u, e[2] - 1.6 + (MUD[2] - e[2] + 1.6) * u], roll: -0.15 - 0.5 * u, phase: "drop" };
  }
  return { p: [MUD[0], MUD[1] - 0.25 * smooth((t - TL) / 0.4), MUD[2]], roll: 0, phase: "mud" };
};

// ---------------- shots ----------------
export type Light = "day" | "golden";
export type Scene = "hook" | "away" | "est" | "circus" | "tuffi" | "board" | "sway" | "panic" | "crash" | "lucky" | "photog" | "montage"
  | "physics" | "wade" | "hurt" | "fined" | "later" | "milk" | "dives";
export type ShotDef = { id: number; a: number; b: number; light: Light; set: Scene; tau: (t: number) => number; hole: boolean };
/** shot cut points: the cut lands 3 frames before its word */
const cutAt = (i: number) => WF(i) - 3;
const CUTS: [Scene, number][] = [
  ["hook", 0], ["away", 14], ["est", 17], ["circus", 32], ["tuffi", 47], ["board", 58], ["sway", 67], ["panic", 77], ["crash", 87],
  ["lucky", 104], ["photog", 110], ["montage", 118], ["physics", 128], ["wade", 139], ["hurt", 148], ["fined", 155], ["later", 167],
  ["milk", 171], ["dives", 179],
];
const real = (t: number) => t;
const TAU: Partial<Record<Scene, (t: number) => number>> = {
  hook: (t) => TC + 0.42 + 0.22 * t, // flash-forward in slow motion: Tuffi hanging in the air outside the broken car
  away: (t) => TL + 40 + (t - W(14)), // she wades out of the river
  est: (t) => t - 300, // an earlier car on its way through town
  physics: (t) => (t < W(132) ? TL - 0.17 + 0.1 * (t - W(128)) : t), // the landing again, slowly
  wade: (t) => TL + 30 + (t - W(139)),
  photog: (t) => Math.max(t, TC + 6),
};
const META: Record<Scene, { light: Light; hole: boolean }> = {
  hook: { light: "day", hole: true }, away: { light: "day", hole: true }, est: { light: "day", hole: false }, circus: { light: "day", hole: false },
  tuffi: { light: "day", hole: false }, board: { light: "day", hole: false }, sway: { light: "day", hole: false }, panic: { light: "day", hole: false },
  crash: { light: "day", hole: false }, lucky: { light: "day", hole: true }, photog: { light: "day", hole: true }, montage: { light: "day", hole: true },
  physics: { light: "day", hole: true }, wade: { light: "day", hole: true }, hurt: { light: "day", hole: true }, fined: { light: "day", hole: true },
  later: { light: "golden", hole: false }, milk: { light: "golden", hole: false }, dives: { light: "golden", hole: false },
};
export const SHOTS: ShotDef[] = CUTS.map(([set, wi], k) => ({
  id: k + 1, a: k === 0 ? 0 : cutAt(wi), b: k + 1 < CUTS.length ? cutAt(CUTS[k + 1][1]) : TOTAL,
  tau: TAU[set] ?? real, ...META[set], set,
}));
export const SID: Record<Scene, number> = Object.fromEntries(SHOTS.map((s) => [s.set, s.id])) as Record<Scene, number>;
/** crossfades (frames) at place/time changes */
export const XFADE: Record<number, number> = { [SID.montage]: 8, [SID.physics]: 6, [SID.later]: 12, [SID.milk]: 8, [SID.dives]: 12 };
export const FLASH_AT = SHOTS[SID.est - 1].a;

export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];
export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (const s of SHOTS) {
    const x = XFADE[s.id];
    if (x && f >= s.a - x / 2 && f < s.a + x / 2) return [{ id: s.id - 1, alpha: 1 }, { id: s.id, alpha: (f - (s.a - x / 2) + 1) / (x + 1) }];
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};
/** story time of shot id at film time t */
export const tauAt = (id: number, t: number) => SHOTS[id - 1].tau(t);
/** the side wall has burst open (story time) */
export const holeAt = (id: number, t: number) => SHOTS[id - 1].hole || tauAt(id, t) >= TC;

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
const S0 = (s: Scene) => SHOTS[SID[s] - 1].a;
const F = WF;
/** a camera riding with the car: local pos/look (car frame, sway included) */
const inCar = (id: number, pos: V3, look: V3, k: number, rest: Partial<Cam> = {}) => (f: number): Shot => {
  const t = tauAt(id, T(f)), d = dolly(pos, look, k, rest);
  return { ...d, pos: carToWorld(t, d.pos), look: carToWorld(t, d.look), roll: (rest.roll ?? 0) + 0.6 * carRoll(t) };
};

// 1 hook: low over the river looking up at Tuffi in mid-air beside the broken car
const H1a = (f: number) => { const fl = tuffiFall(tauAt(SID.hook, T(f))).p; return dolly([fl[0] + 6.5, 2.4, -17.5], [fl[0] - 0.4, 9.6, -2.6], pushK(f, 0, 0.0028), { fov: 52, roll: 0.05 }); };
// 2 away: she wades out, dripping and pleased
const A2a = (f: number) => dolly([12.5, 1.7, -12.5], [8.0, 1.3, -6.2], pushK(f, S0("away"), 0.003), { fov: 40 });
// 3 est: aerial along the valley, then under the track as a car glides overhead
const E3a = (f: number) => zoom([-150, 52, 70], [-40, 6, -2], 44, pushK(f, S0("est"), 0.0016));
const E3b = (f: number) => dolly([-8, 4.6, -9.6], [-24, 14.5, 0], pushK(f, F(21) - 3, 0.002, 0.005, 30), { fov: 50, roll: -0.03 });
// 4 circus: the quay by the station, the wagon, the director and Tuffi; closer on "take a baby elephant for a ride"
const C4a = (f: number) => dolly([-38, 5.4, 9.5], [-56, 8.5, 12.5], pushK(f, S0("circus"), 0.0022), { fov: 50 });
const C4b = (f: number) => dolly([-47.6, 4.6, 12.0], [-55.4, 6.2, 15.6], pushK(f, F(40) - 3, 0.0022, 0.006, 30), { fov: 44, roll: 0.03 });
// 5 tuffi: close on her; then the official with his stamp on "the city said yes"
const T5a = (f: number) => dolly([-51.8, 4.9, 12.6], [-55.6, 4.6, 16.2], pushK(f, S0("tuffi"), 0.0026), { fov: 38 });
const T5b = (f: number) => dolly([DESK[0] + 0.6, D0 + 1.85, DESK[2] - 3.2], [DESK[0] - 0.1, D0 + 1.3, DESK[2] + 0.3], pushK(f, F(54) - 3, 0.0024, 0.006, 26), { fov: 38, roll: -0.03 });
// 6 board: on the station platform, reporters squeezing in
const B6a = (f: number) => dolly([-67.2, CAR_Y + 2.3, 6.6], [-70.4, CAR_Y + 1.3, 1.0], pushK(f, S0("board"), 0.0024), { fov: 52 });
// 7 sway: beside the track as the car pulls out and starts to rock; then inside, close on Tuffi
const S7a = (f: number): Shot => {
  const t = T(f), x = carX(t);
  return { pos: [Math.max(x + 9, -54) + 2, CAR_Y + 2.4, -13.5], look: [x + 1, CAR_Y + 1.0, 0], fov: 46 };
};
const S7b = inCar(SID.sway, [2.2, 1.5, 6.0], [-0.6, 1.25, 0], 1, { fov: 34 });
const S7bk = (f: number) => inCar(SID.sway, [1.8, 1.5, 4.5], [-0.6, 1.25, 0], pushK(f, F(72) - 3, 0.003), { fov: 42 })(f);
// 8 panic: the cutaway car (near wall left out), Tuffi trumpeting, then running
const P8a = (f: number) => inCar(SID.panic, [-0.6, 1.5, 11.0], [-0.75, 1.25, 0], pushK(f, S0("panic"), 0.0022, 0.006, 26), { fov: 48 })(f);
const P8b = (f: number) => inCar(SID.panic, [-0.6, 1.5, 11.0], [-0.75, 1.25, 0], pushK(f, F(80) - 3, 0.0025, 0.007, 24), { fov: 48, roll: 0.04 })(f);
// 9 crash: from the south quay, the side wall bursts, the hang, then down with her into the river
const K9a = (f: number) => dolly([16, 6.2, -24], [1.5, 9.6, -1], pushK(f, S0("crash"), 0.002), { fov: 46 });
const K9b = (f: number) => dolly([11.5, 4.0, -10.2], [5.0, 1.3, -4.8], pushK(f, F(99) - 3, 0.002), { fov: 48 });
// 10 lucky: low at the water, Tuffi sitting in the mud
const L10a = (f: number) => dolly([10.6, 1.3, -11.4], [MUD[0], 1.0, MUD[2]], pushK(f, S0("lucky"), 0.0028, 0.006, 26), { fov: 38 });
// 11 photog: up at the hole: every photographer still on board
const G11a = (f: number) => dolly([CAR_STOP_X - 4.5, 6.0, -9.4], [CAR_STOP_X + 0.2, CAR_Y + 1.6, -1.2], pushK(f, S0("photog"), 0.0024, 0.005, 26), { fov: 40, roll: 0.03 });
// 12 montage: over the table with the print
const M12a = (f: number) => dolly([PHOTO_T[0] + 0.05, D0 + 3.0, PHOTO_T[2] - 0.5], [PHOTO_T[0], D0 + 0.95, PHOTO_T[2] + 0.02], pushK(f, S0("montage"), 0.0026, 0.006, 26), { fov: 38 });
// 13 physics: the landing again, slowly; then the mattress beside the hard street
const Y13a = (f: number) => dolly([10.5, 1.4, -10.8], [MUD[0], 1.2, MUD[2]], pushK(f, S0("physics"), 0.0026), { fov: 40 });
const Y13b = (f: number) => dolly([MATT[0] + 0.3, D0 + 1.5, MATT[2] - 5.4], [MATT[0] - 0.35, D0 + 0.9, MATT[2]], pushK(f, F(132) - 3, 0.0024), { fov: 42 });
// 14 wade: out of the river, a plaster on her bottom
const D14a = (f: number) => dolly([11.5, 1.6, -11.5], [7.5, 1.3, -6.0], pushK(f, S0("wade"), 0.0026), { fov: 40 });
// 15 hurt: two reporters and a passenger with bruises
const U15a = (f: number) => dolly([-42.8, D0 + 1.9, 8.6], [-43.3, D0 + 1.4, 16.0], pushK(f, S0("hurt"), 0.0026, 0.005, 26), { fov: 46 });
// 16 fined: the director and the official, each with a fine
const N16a = (f: number) => dolly([-52.2, D0 + 1.85, 8.2], [-52.1, D0 + 1.45, 15.6], pushK(f, S0("fined"), 0.0025, 0.006, 26), { fov: 44 });
// 17 later (golden): Tuffi, grown, in front of the circus tent
const Q17a = (f: number) => dolly([TENT[0] - 8.5, D0 + 2.2, TENT[2] + 17.0], [TENT[0] - 3.0, D0 + 2.6, TENT[2] + 5.0], pushK(f, S0("later"), 0.0022), { fov: 44 });
// 18 milk: the crate of bottles on the doorstep
const Q18a = (f: number) => dolly([CRATE[0] + 0.3, D0 + 1.15, CRATE[2] - 2.5], [CRATE[0], D0 + 0.62, CRATE[2]], pushK(f, S0("milk"), 0.0026, 0.005, 26), { fov: 36 });
// 19 dives: the evening wide over the river, a car passing, crane up
const R19a = (f: number) => dolly([30, 5.5, -20], [2, 11, 0], pushK(f, S0("dives"), 0.0018), { fov: 46 });
const R19b = (f: number): Shot => {
  const f0 = F(182) - 3, a = R19a(f0), s = glide((f - f0) / Math.max(30, TOTAL - f0 - 6));
  const B: V3 = [48, 30, -46], L: V3 = [-20, 8, 4];
  return { pos: a.pos.map((v, i) => v + (B[i] - v) * s) as V3, look: a.look.map((v, i) => v + (L[i] - v) * s) as V3, fov: 46, roll: 0 };
};

const CAMS: Record<number, Key[]> = {
  [SID.hook]: [{ f: 0, s: H1a }],
  [SID.away]: [{ f: S0("away"), s: A2a }],
  [SID.est]: [{ f: S0("est"), s: E3a }, { f: F(21) - 3, cut: true, s: E3b }],
  [SID.circus]: [{ f: S0("circus"), s: C4a }, { f: F(40) - 3, cut: true, s: C4b }],
  [SID.tuffi]: [{ f: S0("tuffi"), s: T5a }, { f: F(54) - 3, cut: true, s: T5b }],
  [SID.board]: [{ f: S0("board"), s: B6a }],
  [SID.sway]: [{ f: S0("sway"), s: S7a }, { f: F(72) - 3, cut: true, s: S7bk }],
  [SID.panic]: [{ f: S0("panic"), s: P8a }, { f: F(80) - 3, cut: true, s: P8b }],
  [SID.crash]: [{ f: S0("crash"), s: K9a }, { f: F(99) - 3, dur: 14, s: K9b }],
  [SID.lucky]: [{ f: S0("lucky"), s: L10a }],
  [SID.photog]: [{ f: S0("photog"), s: G11a }],
  [SID.montage]: [{ f: S0("montage"), s: M12a }],
  [SID.physics]: [{ f: S0("physics"), s: Y13a }, { f: F(132) - 3, cut: true, s: Y13b }],
  [SID.wade]: [{ f: S0("wade"), s: D14a }],
  [SID.hurt]: [{ f: S0("hurt"), s: U15a }],
  [SID.fined]: [{ f: S0("fined"), s: N16a }],
  [SID.later]: [{ f: S0("later"), s: Q17a }],
  [SID.milk]: [{ f: S0("milk"), s: Q18a }],
  [SID.dives]: [{ f: S0("dives"), s: R19a }, { f: F(182) - 3, cut: true, s: R19b }],
};
void S7b;

// impact kicks (time, strength)
const KICKS: [number, number][] = [
  [W(46) - 0.03, 0.35], [W(57) - 0.03, 0.5], [W(78) - 0.03, 0.8], [W(80) - 0.03, 0.9], [W(84), 0.5], [TC, 1.4], [TL, 1.6],
  [W(127) - 0.03, 0.4], [W(134) - 0.03, 0.5], [W(166) - 0.03, 0.5],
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
  const c = run(CAMS[id], f), a = SHOTS[id - 1].set === "hook" ? 0 : kickAt(T(f));
  if (!a) return c;
  const d: V3 = [c.look[0] - c.pos[0], c.look[1] - c.pos[1], c.look[2] - c.pos[2]];
  const L = Math.hypot(...d), h = Math.hypot(d[0], d[2]) || 1;
  const m = (3 / 640) * Math.tan((c.fov * Math.PI) / 360) * L * a;
  return { ...c, look: [c.look[0] - (d[2] / h) * m, c.look[1] + 0.6 * m, c.look[2] + (d[0] / h) * m], roll: c.roll + a * 0.004 };
};

// ---------------- lens ----------------
export type Dof = { f: number; dur?: number; cInf: number; focus?: (f: number) => V3 };
const tuffiAt = (id: number) => (f: number): V3 => { const p = tuffiFall(tauAt(id, T(f))).p; return [p[0], p[1] + 1.2, p[2]]; };
export const DOF: Dof[] = [
  { f: 0, cInf: 8, focus: tuffiAt(SID.hook) },
  { f: S0("away"), cInf: 11, focus: () => [8.0, 1.3, -6.2] },
  { f: S0("est"), cInf: 0 },
  { f: S0("circus"), cInf: 7, focus: () => [-55.4, D0 + 1.6, 16.2] },
  { f: F(40) - 3, cInf: 11, focus: () => [-55.4, D0 + 1.6, 16.2] },
  { f: S0("tuffi"), cInf: 13, focus: () => [-55.6, D0 + 1.4, 16.4] },
  { f: F(54) - 3, cInf: 12, focus: () => [DESK[0] - 0.1, D0 + 1.5, DESK[2] + 0.6] },
  { f: S0("board"), cInf: 10, focus: () => [-66.6, CAR_Y + 1.5, 2.6] },
  { f: S0("sway"), cInf: 0 },
  { f: F(72) - 3, cInf: 12 },
  { f: S0("panic"), cInf: 8 },
  { f: S0("crash"), cInf: 0 },
  { f: S0("lucky"), cInf: 12, focus: () => [MUD[0], 1.1, MUD[2]] },
  { f: S0("photog"), cInf: 7, focus: () => [CAR_STOP_X, CAR_Y + 1.6, -1.2] },
  { f: S0("montage"), cInf: 12, focus: () => [PHOTO_T[0], D0 + 0.95, PHOTO_T[2]] },
  { f: S0("physics"), cInf: 10, focus: () => [MUD[0], 1.1, MUD[2]] },
  { f: F(132) - 3, cInf: 10, focus: () => [MATT[0] + 0.4, D0 + 0.8, MATT[2]] },
  { f: S0("wade"), cInf: 11, focus: (f) => tuffiAt(SID.wade)(f) },
  { f: S0("hurt"), cInf: 12, focus: () => [-43.4, D0 + 1.6, 16.0] },
  { f: S0("fined"), cInf: 12, focus: () => [-52.1, D0 + 1.6, 15.6] },
  { f: S0("later"), cInf: 6, focus: () => [TENT[0] - 3.5, D0 + 1.6, TENT[2] + 6.5] },
  { f: S0("milk"), cInf: 13, focus: () => [CRATE[0], D0 + 0.5, CRATE[2]] },
  { f: S0("dives"), cInf: 0 },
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
  { a: S0("circus"), b: F(40) - 3, kit: "plant_bushDetailed", pos: [-40.2, D0, 12.6], s: 1.1, yaw: 0.4 },
  { a: S0("hurt"), b: SHOTS[SID.hurt - 1].b, kit: "lantern", pos: [-40.6, D0, 13.1], s: 3.0, yaw: 0.2 },
  { a: S0("milk"), b: SHOTS[SID.milk - 1].b, kit: "plant_bush", pos: [CRATE[0] + 1.25, D0, CRATE[2] - 0.7], s: 0.7, yaw: 0.8 },
];
export const add3 = add;
