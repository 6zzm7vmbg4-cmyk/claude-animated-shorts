// Timeline of the Hindenburg short ("Lighter Than Air"): every shot, camera key, kick and reaction is tied to a WORD
// of the voice-over (words.json, [{w, s, e}] in seconds), so a new voice only means a new words.json.
// Story physics: the ship (LZ 129, 245 m) hangs nose-first toward the mooring mast; the fire starts on top just ahead
// of the upper fin at s = 0 (s = story seconds after ignition), the skin burns away from the tail forward (burnU),
// the tail sinks to the sand while the nose rises, then the nose falls; 34 s after the first flame it is all down.
// Camera grammar as in the bridge/molasses shorts: smootherstep glides, creeping push-ins, hard cuts on big reframes,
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
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
/** piecewise-linear through [x, y] keys */
const pw = (keys: [number, number][], x: number) => {
  if (x <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (x <= keys[i][0]) return lerp(keys[i - 1][1], keys[i][1], (x - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0]));
  return keys[keys.length - 1][1];
};

// ---------------- the place: NAS Lakehurst ----------------
export const SHIP_L = 245, SHIP_R = 20.5; // 804 ft long, 135 ft across
export const MAST: V3 = [0, 0, 0]; // mooring mast foot
export const MAST_H = 23;
export const HANGAR: V3 = [-120, 0, -260]; // Hangar No. 1 centre (293 x 107 x 59 m), long axis along x
export const FENCE_Z = 70; // spectators behind the fence (z > 70)
export const DEPOT: V3 = [70, 0, -120]; // the Navy's helium cylinders by the field edge
export const ROOM: V3 = [260, 0, 200]; // the smoking-room set (only visible in its shot)
export const CAMS_PLAT: V3 = [-30, 0, 86]; // newsreel cameras on a platform behind the fence
/** where the ship hovers for landing: nose tip, centre line height */
export const HOVER: V3 = [-48, 78, 6];

// ---------------- the fire (s = seconds after the first flame) ----------------
/** fraction of the hull (0 = tail tip, 1 = nose tip) whose skin has burned away */
export const burnU = (s: number) => (s <= 0.25 ? 0 : s < 4 ? 0.08 + 0.34 * smooth((s - 0.25) / 3.75) : Math.min(1.02, 0.42 + 0.6 * smooth((s - 4) / 24)));
/** centre-line height of the tail tip and the nose tip */
export const tailY = (s: number) => (s <= 0 ? HOVER[1] : lerp(HOVER[1], 6, smooth((s - 1.5) / 12)));
export const noseY = (s: number) => (s <= 0 ? HOVER[1] : s < 18 ? lerp(HOVER[1], 112, smooth((s - 2) / 12)) : lerp(112, 8, smooth((s - 18) / 16) ** 1.4));
/** wreck settling (0 = intact ring shape .. 1 = sagged frame lying on the sand) */
export const squashAt = (s: number) => smooth((s - 30) / 12) * 0.55;

// ---------------- shots ----------------
export type Light = "day" | "golden";
export type ShipMode = "cruise" | "hover" | "fire" | "wreck" | "none";
export type Scene = "hook" | "hook2" | "est" | "balloon" | "helium" | "depot" | "hydrogen" | "smoke" | "ropes" | "flame" | "fire" | "escape"
  | "memorial" | "newsreel" | "today";
export type ShotDef = { id: number; a: number; b: number; light: Light; set: Scene; tau: (t: number) => number; ship: ShipMode };
/** shot cut points: the cut lands 3 frames before its word */
const cutAt = (i: number) => WF(i) - 3;
const CUTS: [Scene, number][] = [
  ["hook", 0], ["hook2", 13], ["est", 21], ["balloon", 37], ["helium", 60], ["depot", 68], ["hydrogen", 80], ["smoke", 90], ["ropes", 106],
  ["flame", 114], ["fire", 120], ["escape", 140], ["memorial", 166], ["newsreel", 176], ["today", 185],
];
// story time s (seconds after the first flame) for each shot at film time t
export const T_FLAME = W(119) - 0.08; // the flame appears just before "flame"
const TAU: Partial<Record<Scene, (t: number) => number>> = {
  hook: (t) => 5.5 + 0.9 * t, // flash-forward in slow motion: the fireball and the sinking tail
  hook2: (t) => 36 + (t - W(13)),
  flame: (t) => t - T_FLAME,
  // the fire compressed onto the words: "fireball" s 3.5, "tail sinks" s 11, "nose hits the ground" s 28 -> 34
  fire: (t) => pw([[W(120) - 0.1, 0.8], [W(130), 3.4], [W(133), 11], [W(137), 27], [WE(139), 34], [WE(139) + 3, 36]], t),
  escape: (t) => 23.5 + (t - W(140)) * 1.35,
  memorial: (t) => 900 + t,
  newsreel: (t) => 14 + 0.6 * (t - W(176)),
};
const META: Record<Scene, { light: Light; ship: ShipMode }> = {
  hook: { light: "golden", ship: "fire" }, hook2: { light: "golden", ship: "fire" },
  est: { light: "day", ship: "cruise" }, balloon: { light: "day", ship: "cruise" }, helium: { light: "day", ship: "cruise" },
  depot: { light: "day", ship: "cruise" }, hydrogen: { light: "day", ship: "cruise" }, smoke: { light: "day", ship: "none" },
  ropes: { light: "golden", ship: "hover" }, flame: { light: "golden", ship: "fire" }, fire: { light: "golden", ship: "fire" },
  escape: { light: "golden", ship: "fire" }, memorial: { light: "golden", ship: "wreck" }, newsreel: { light: "golden", ship: "fire" },
  today: { light: "day", ship: "none" },
};
export const SHOTS: ShotDef[] = CUTS.map(([set, wi], k) => ({
  id: k + 1, a: k === 0 ? 0 : cutAt(wi), b: k + 1 < CUTS.length ? cutAt(CUTS[k + 1][1]) : TOTAL,
  tau: TAU[set] ?? ((t: number) => t - T_FLAME), ...META[set], set,
}));
export const SID: Record<Scene, number> = Object.fromEntries(SHOTS.map((s) => [s.set, s.id])) as Record<Scene, number>;
/** crossfades (frames) at place/time changes */
export const XFADE: Record<number, number> = { [SID.smoke]: 8, [SID.ropes]: 10, [SID.memorial]: 12, [SID.newsreel]: 8, [SID.today]: 14 };
export const FLASH_AT = SHOTS[SID.est - 1].a;

export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];
export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (const s of SHOTS) {
    const x = XFADE[s.id];
    if (x && f >= s.a - x / 2 && f < s.a + x / 2) return [{ id: s.id - 1, alpha: 1 }, { id: s.id, alpha: (f - (s.a - x / 2) + 1) / (x + 1) }];
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};
/** story seconds after the first flame for shot id at film time t */
export const sAt = (id: number, t: number) => SHOTS[id - 1].tau(t);

// ---------------- the ship's pose ----------------
/** nose tip, heading (yaw about y: 0 = nose toward +x), pitch (nose up > 0), burned fraction, sag */
export type ShipPose = { nose: V3; yaw: number; pitch: number; burn: number; sag: number; visible: boolean };
const cruise = (set: Scene, t0: number): ShipPose => {
  const t = t0 - SHOTS[SID[set] - 1].a / FPS;
  // circling the field in the afternoon, waiting out the storms: a slow pass from left to right behind the crowd
  const base: Record<string, [V3, number]> = {
    est: [[60 + 6 * t, 120, -150], 0], balloon: [[80 + 6 * t, 125, -140], 0], helium: [[40 + 6 * t, 95, -90], 0],
    depot: [[40 + 6 * t, 95, -90], 0], hydrogen: [[60 + 6 * t, 70, -10], 0],
  };
  const [p, yaw] = base[set] ?? [[0, 150, -150], 0];
  return { nose: [p[0] + 0 * yaw, p[1], p[2]], yaw, pitch: 0, burn: 0, sag: 0, visible: true };
};
export const shipAt = (id: number, t: number): ShipPose => {
  const s = SHOTS[id - 1];
  if (s.ship === "none") return { nose: [0, -500, 0], yaw: 0, pitch: 0, burn: 0, sag: 0, visible: false };
  if (s.ship === "cruise") return cruise(s.set, t);
  const sB = s.ship === "hover" ? -5 : s.ship === "wreck" ? 900 : sAt(id, t);
  const ny = s.ship === "hover" ? HOVER[1] + 0.6 * Math.sin(t * 0.7) : noseY(sB), ty = s.ship === "hover" ? HOVER[1] : tailY(sB);
  const pitch = Math.asin(Math.max(-0.9, Math.min(0.9, (ny - ty) / SHIP_L)));
  // the nose stays roughly over its landing spot; it drifts a few metres back as the tail sinks
  const nx = HOVER[0] - 14 * smooth((sB - 2) / 14) + 8 * smooth((sB - 20) / 14);
  return { nose: [nx, ny, HOVER[2]], yaw: 0, pitch, burn: burnU(sB), sag: squashAt(sB), visible: true };
};
/** world point on the hull at fraction u (0 tail .. 1 nose), around angle a (0 = +z side, PI/2 = top), radius k x r(u) */
export const hullR = (u: number) => {
  const K: [number, number][] = [[0, 0.03], [0.05, 0.22], [0.12, 0.45], [0.25, 0.75], [0.4, 0.94], [0.55, 1], [0.7, 0.99], [0.82, 0.92], [0.9, 0.8], [0.95, 0.62], [0.98, 0.4], [1, 0.0]];
  return SHIP_R * Math.sqrt(Math.max(0, pw(K, u)) * (2 - pw(K, u))) * 0.98;
};
export const hullPoint = (P: ShipPose, u: number, a: number, k = 1): V3 => {
  const lx = -(1 - u) * SHIP_L, r = hullR(u) * k;
  const ly = Math.sin(a) * r * (1 - P.sag), lz = Math.cos(a) * r;
  const cp = Math.cos(P.pitch), sp = Math.sin(P.pitch);
  const x1 = lx * cp - ly * sp, y1 = lx * sp + ly * cp;
  const cy = Math.cos(P.yaw), sy = Math.sin(P.yaw);
  return [P.nose[0] + x1 * cy + lz * sy, P.nose[1] + y1, P.nose[2] - x1 * sy + lz * cy];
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
const sa = (sc: Scene) => SHOTS[SID[sc] - 1].a;
const F = WF;
const shipPt = (sc: Scene, f: number, u: number, a = 0, k = 1) => hullPoint(shipAt(SID[sc], T(f)), u, a, k);

// the kid with the balloon in the crowd, the window passengers jump from, the gondola, etc.
export const KID_AT: V3 = [12, 0, 76];
// shot 1 (hook): from the sand beyond the fence, low, the burning ship filling the frame; slow zoom
const H1a = (f: number) => zoom([110, 2, 110], [-130, 72, 6], 50, pushK(f, 0, 0.0022));
// shot 1b ("most of the people on board survived"): people running out of the smoke toward the lens
const H1b = (f: number) => dolly([-58, 1.7, 52], [-72, 4.5, 20], pushK(f, sa("hook2"), 0.0025), { fov: 50, roll: 0.03 });
// shot 2 (establishing): aerial over the pine barrens and the hangar, the ship passing; then low in the crowd
const E2a = (f: number) => zoom([250, 70, -60], [-40, 100, -150], 50, pushK(f, sa("est"), 0.0016));
const E2b = (f: number) => dolly([190, 1.7, 40], [-10, 110, -150], pushK(f, F(25) - 3, 0.0018, 0.005, 30), { fov: 55 });
// shot 3 (party balloon): the kid at the fence with a red balloon, the ship high behind
const B3a = (f: number) => dolly([KID_AT[0] + 2.2, 1.0, KID_AT[2] + 3.4], [KID_AT[0] - 0.4, 1.9, KID_AT[2] - 2], pushK(f, sa("balloon"), 0.002), { fov: 50 });
const B3b = (f: number) => dolly([KID_AT[0] + 1.4, 0.6, KID_AT[2] + 2.6], [KID_AT[0] - 0.3, 3.0, KID_AT[2] - 2.5], pushK(f, F(47) - 3, 0.0022, 0.005, 30), { fov: 54, roll: -0.03 });
// shot 4 (designed for helium): looking up at the hull
const He4a = (f: number) => dolly([170, 1.8, 30], [-20, 90, -90], pushK(f, sa("helium"), 0.002), { fov: 52 });
// shot 5 (America's helium): the Navy officer at the helium cylinders, shaking his head
const D5a = (f: number) => dolly([DEPOT[0] + 4.5, 1.7, DEPOT[2] + 7.5], [DEPOT[0] - 0.5, 1.6, DEPOT[2] - 0.5], pushK(f, sa("depot"), 0.0022, 0.005, 30), { fov: 42 });
// shot 6 (hydrogen): under the belly as it passes low, then wider on "it burns"
const Y6a = (f: number) => dolly([-40, 2, 6], [-60, 65, -10], pushK(f, sa("hydrogen"), 0.0022), { fov: 62, roll: 0.03 });
const Y6b = (f: number) => dolly([190, 3, 60], [-20, 70, -10], pushK(f, F(87) - 3, 0.002, 0.006, 30), { fov: 52 });
// shot 7 (smoking room): inside the room, the steward at the airlock; closer on the electric lighter
const S7a = (f: number) => dolly([ROOM[0] + 0.1, 1.6, ROOM[2] + 5.2], [ROOM[0] - 0.3, 1.3, ROOM[2] - 2], pushK(f, sa("smoke"), 0.0022), { fov: 50 });
const S7b = (f: number) => dolly([ROOM[0] + 1.6, 1.5, ROOM[2] + 0.2], [ROOM[0] - 0.9, 1.4, ROOM[2] - 2.05], pushK(f, F(102) - 3, 0.002, 0.006, 26), { fov: 40, roll: 0.03 });
// shot 8 (landing ropes): the nose above the ground crew, ropes falling
const R8a = (f: number) => dolly([5, 1.7, 55], [-42, 30, 6], pushK(f, sa("ropes"), 0.002, 0.005, 30), { fov: 62 });
// shot 9 (near the tail, a flame): close on the top of the hull ahead of the upper fin
const L9a = (f: number) => zoom([-180, 60, 120], [-258, 92, 6], 20, pushK(f, sa("flame"), 0.0025, 0.006, 30));
// shot 10 (fireball, tail sinks, nose hits the ground): from the crowd, wide
const X10a = (f: number) => { const m = shipPt("fire", f, 0.6); return zoom([90, 1.8, 120], [-120, 12 + 0.62 * m[1], 6], 54, pushK(f, sa("fire"), 0.0018)); };
// shot 11 (luckily it sinks; people jump; ground crew runs in)
const P11a = (f: number) => { const m = shipPt("escape", f, 0.6); return dolly([60, 2.2, 85], [-100, 6 + 0.5 * m[1], 6], pushK(f, sa("escape"), 0.0018), { fov: 52, roll: -0.03 }); };
const P11b = (f: number) => zoom([-100, 2.5, 100], [-150, 14, 14], 50, pushK(f, F(151) - 3, 0.002, 0.005, 30));
// shot 12 (36 died): quiet high wide over the smoking wreck at dusk
const M12a = (f: number) => zoom([110, 45, 100], [-130, 0, 6], 46, pushK(f, sa("memorial"), 0.0012));
// shot 13 (newsreels): behind the cameramen on their platform, the burning ship beyond
const N13a = (f: number) => zoom([CAMS_PLAT[0] + 6, 3.4, CAMS_PLAT[2] + 8], [-100, 32, 6], 60, pushK(f, sa("newsreel"), 0.0022));
// shot 14 (today: helium): a modern blimp over the field on a clear day; crane up to the end title
export const BLIMP: V3 = [-30, 70, -40];
const Z14a = (f: number) => dolly([60, 1.8, 80], [-10, 40, -40], pushK(f, sa("today"), 0.0018), { fov: 50 });
const Z14b = (f: number) => dolly([80, 30, 120], [-20, 64, -40], pushK(f, F(190) - 3, 0.0015), { fov: 46 });

const CAMS: Record<number, Key[]> = {
  [SID.hook]: [{ f: 0, s: H1a }],
  [SID.hook2]: [{ f: sa("hook2"), s: H1b }],
  [SID.est]: [{ f: sa("est"), s: E2a }, { f: F(25) - 3, cut: true, s: E2b }],
  [SID.balloon]: [{ f: sa("balloon"), s: B3a }, { f: F(47) - 3, cut: true, s: B3b }],
  [SID.helium]: [{ f: sa("helium"), s: He4a }],
  [SID.depot]: [{ f: sa("depot"), s: D5a }],
  [SID.hydrogen]: [{ f: sa("hydrogen"), s: Y6a }, { f: F(87) - 3, cut: true, s: Y6b }],
  [SID.smoke]: [{ f: sa("smoke"), s: S7a }, { f: F(102) - 3, cut: true, s: S7b }],
  [SID.ropes]: [{ f: sa("ropes"), s: R8a }],
  [SID.flame]: [{ f: sa("flame"), s: L9a }],
  [SID.fire]: [{ f: sa("fire"), s: X10a }],
  [SID.escape]: [{ f: sa("escape"), s: P11a }, { f: F(151) - 3, cut: true, s: P11b }],
  [SID.memorial]: [{ f: sa("memorial"), s: M12a }],
  [SID.newsreel]: [{ f: sa("newsreel"), s: N13a }],
  [SID.today]: [{ f: sa("today"), s: Z14a }, { f: F(190) - 3, dur: 40, s: Z14b }],
};

// impact kicks (time, strength): the fireball, the tail hitting the sand, the nose hitting the ground
const KICKS: [number, number][] = [[W(130) - 0.03, 1.5], [W(133), 0.7], [W(137), 1.1], [T_FLAME, 0.35]];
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
  { f: 0, cInf: 0 }, // hook: the ship stays readable
  { f: sa("hook2"), cInf: 8, focus: () => [-70, 1.6, 36] },
  { f: sa("est"), cInf: 0 },
  { f: sa("balloon"), cInf: 11, focus: () => [KID_AT[0], 1.1, KID_AT[2]] },
  { f: sa("helium"), cInf: 0 },
  { f: sa("depot"), cInf: 11, focus: () => [DEPOT[0] + 0.6, 1.6, DEPOT[2] + 1.6] },
  { f: sa("hydrogen"), cInf: 0 },
  { f: sa("smoke"), cInf: 8, focus: () => [ROOM[0] + 0.9, 1.2, ROOM[2] - 2.0] },
  { f: F(102) - 3, cInf: 12, focus: () => [ROOM[0] - 0.9, 1.4, ROOM[2] - 2.05] },
  { f: sa("ropes"), cInf: 0 },
  { f: sa("escape"), cInf: 0 },
  { f: F(151) - 3, cInf: 0 },
  { f: sa("memorial"), cInf: 0 },
  { f: sa("newsreel"), cInf: 9, focus: () => [CAMS_PLAT[0] + 0.6, 3.6, CAMS_PLAT[2] + 0.3] },
  { f: sa("today"), cInf: 0 },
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
  { a: sa("hook2"), b: sa("est"), kit: "plant_bushDetailed", pos: [-61.5, 0, 48.6], s: 1.1, yaw: 0.4 },
  { a: sa("today"), b: F(190) - 3, kit: "plant_bushDetailed", pos: [57.5, 0, 76.4], s: 1.1, yaw: 1.2 },
];
