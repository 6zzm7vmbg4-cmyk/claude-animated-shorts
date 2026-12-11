// On-screen notes: hand-lettered paper tags with the hard facts (date, sizes, gases, times, numbers) and arrows that
// point at the thing they name. Every note is tied to a word of the voice-over like the rest of the timeline, and
// an arrow's tip is a WORLD point projected through the same camera the shot uses (camAt), so it sticks to the
// object while the camera glides. Layout is in the 1080x1920 design frame and scales with the output.
import React, { useEffect, useState } from "react";
import * as THREE from "three";
import { AbsoluteFill, continueRender, delayRender, staticFile, useCurrentFrame } from "remotion";
import { FPS, SID, SHOTS, Scene, TOTAL, V3, WF, camAt, shipAt, hullPoint, KID_AT, DEPOT, ROOM, CAMS_PLAT, MAST_H } from "./story";

const INK = "#241726", PAPER = "#fff3d6", ACCENT = "#c0392b";
const FONT = "HindenburgHand";

type Note = {
  scene: Scene; a: number; b: number; // frames
  title: string; sub?: string;
  x: number; y: number; tilt?: number; // tag centre in the 1080x1920 frame, tilt in degrees
  big?: boolean; // a date / title card: larger, red underline
  anchor?: V3 | ((t: number) => V3); // world point the arrow points at
};

const end = (s: Scene) => SHOTS[SID[s] - 1].b;
const on = (i: number) => WF(i) - 2;
const hull = (sc: Scene, u: number, a: number, k = 1) => (t: number) => hullPoint(shipAt(SID[sc], t), u, a, k);

const NOTES: Note[] = [
  // hook
  { scene: "hook", a: on(1), b: on(8) - 1, title: "LAKEHURST, 1937", sub: "New Jersey, USA", x: 360, y: 300, tilt: -4, big: true },
  { scene: "hook", a: on(8), b: end("hook") - 1, title: "34 seconds", sub: "from first flame to the ground", x: 560, y: 330, tilt: 3, big: true },
  { scene: "hook2", a: on(14), b: end("hook2") - 1, title: "62 of 97 survived", x: 560, y: 330, tilt: -3, big: true },
  // establishing
  { scene: "est", a: on(21), b: on(25) - 4, title: "6 May 1937", sub: "Naval Air Station Lakehurst", x: 560, y: 300, tilt: -3, big: true },
  { scene: "est", a: on(25), b: on(27) - 1, title: "LZ 129 HINDENBURG", sub: "245 m (804 ft) long", x: 560, y: 330, tilt: 2, anchor: hull("est", 0.75, 0, 1) },
  { scene: "est", a: on(27), b: end("est") - 1, title: "Titanic: 269 m", sub: "Hindenburg: 245 m", x: 560, y: 1500, tilt: -2 },
  // balloon
  { scene: "balloon", a: on(46), b: on(51) - 1, title: "party balloon", x: 330, y: 360, tilt: -3 },
  { scene: "balloon", a: on(51), b: end("balloon") - 1, title: "LIGHTER THAN AIR", sub: "the heavier air pushes it up", x: 540, y: 330, tilt: 3, big: true },
  // helium
  { scene: "helium", a: on(62), b: end("helium") - 1, title: "designed for HELIUM", sub: "He · cannot burn", x: 540, y: 1480, tilt: -2 },
  { scene: "depot", a: on(69), b: on(75) - 1, title: "USA: almost all", sub: "of the world's helium", x: 560, y: 330, tilt: 3 },
  { scene: "depot", a: on(75), b: end("depot") - 1, title: "EXPORT BANNED", sub: "Helium Control Act, 1927", x: 560, y: 330, tilt: -3, big: true },
  // hydrogen
  { scene: "hydrogen", a: on(84), b: on(87) - 1, title: "HYDROGEN  H₂", sub: "200,000 m³ of it", x: 560, y: 1400, tilt: 2, big: true },
  { scene: "hydrogen", a: on(85), b: on(87) - 1, title: "lightest gas there is", sub: "≈ 8 % more lift than helium", x: 540, y: 330, tilt: -3 },
  { scene: "hydrogen", a: on(87), b: end("hydrogen") - 1, title: "H₂ + air + spark", sub: "= fire", x: 540, y: 330, tilt: 3, big: true },
  // the smoking room
  { scene: "smoke", a: on(97), b: on(99) - 1, title: "SMOKING ROOM", sub: "on a hydrogen airship", x: 540, y: 330, tilt: -3, big: true },
  { scene: "smoke", a: on(99), b: on(102) - 4, title: "AIRLOCK", sub: "room kept at higher pressure", x: 560, y: 360, tilt: 3, anchor: [ROOM[0] - 2.05, 2.2, ROOM[2] - 2.4] },
  { scene: "smoke", a: on(102), b: end("smoke") - 1, title: "1 electric lighter", sub: "no matches allowed aboard", x: 560, y: 1420, tilt: -2, anchor: [ROOM[0] - 0.9, 1.28, ROOM[2] - 2.44] },
  // landing
  { scene: "ropes", a: on(106), b: on(111) - 1, title: "half a day late", sub: "storms over the field", x: 540, y: 330, tilt: -3 },
  { scene: "ropes", a: on(111), b: end("ropes") - 1, title: "7:21 pm", sub: "landing ropes dropped", x: 560, y: 330, tilt: 3, big: true },
  { scene: "flame", a: on(119), b: end("flame") - 1, title: "7:25 pm", sub: "fire near the upper fin", x: 380, y: 1460, tilt: -3, big: true, anchor: hull("flame", 0.13, Math.PI / 2, 1.06) },
  // the fire
  { scene: "fire", a: on(121), b: on(131) - 1, title: "200,000 m³ hydrogen", sub: "burning in the air", x: 540, y: 330, tilt: 2 },
  { scene: "fire", a: on(131), b: end("fire") - 1, title: "34 seconds", x: 540, y: 330, tilt: -3, big: true },
  // escape
  { scene: "escape", a: on(146), b: on(151) - 1, title: "hydrogen burns UP", sub: "the hull sank down", x: 540, y: 330, tilt: 3 },
  { scene: "escape", a: on(151), b: on(158) - 1, title: "jumped from windows", x: 540, y: 330, tilt: -2, anchor: hull("escape", 0.63, -0.95, 1.02) },
  { scene: "escape", a: on(158), b: end("escape") - 1, title: "ground crew ran IN", x: 540, y: 330, tilt: 2 },
  // memorial
  { scene: "memorial", a: on(166), b: on(169) - 1, title: "36 died", sub: "35 aboard + 1 ground crew", x: 540, y: 360, tilt: -2, big: true },
  { scene: "memorial", a: on(169), b: end("memorial") - 1, title: "62 of 97 lived", x: 540, y: 360, tilt: 2, big: true },
  // newsreel
  { scene: "newsreel", a: on(176), b: end("newsreel") - 1, title: "filmed + broadcast", sub: "seen around the world", x: 560, y: 330, tilt: -3, anchor: [CAMS_PLAT[0] - 0.75, 3.2, CAMS_PLAT[2] - 1.0] },
  // today
  { scene: "today", a: on(186), b: on(190) - 1, title: "HELIUM", sub: "cannot burn", x: 540, y: 330, tilt: -3, big: true },
  { scene: "today", a: WF(196) + 18, b: TOTAL, title: "The Hindenburg disaster", sub: "Lakehurst · 6 May 1937", x: 540, y: 330, tilt: -2, big: true },
];
void KID_AT; void DEPOT; void MAST_H; void FPS;

// ---------------- projection ----------------
const pcam = new THREE.PerspectiveCamera(40, 1080 / 1920, 0.2, 1500);
const pv = new THREE.Vector3();
const project = (scene: Scene, f: number, p: V3): [number, number] | null => {
  const c = camAt(SID[scene], f);
  pcam.fov = c.fov; pcam.updateProjectionMatrix();
  pcam.position.set(...c.pos); pcam.up.set(0, 1, 0); pcam.lookAt(...c.look); pcam.rotateZ(c.roll);
  pcam.updateMatrixWorld();
  pv.set(...p).project(pcam);
  if (pv.z > 1) return null;
  return [(pv.x * 0.5 + 0.5) * 1080, (0.5 - pv.y * 0.5) * 1920];
};

// ---------------- drawing ----------------
const popIn = (k: number) => (k <= 0 ? 0 : k >= 1 ? 1 : 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2); // back-out overshoot
const textW = (s: string, px: number) => s.length * px * 0.5 + 10; // Kalam bold average advance ≈ 0.5 em

const Tag: React.FC<{ n: Note; f: number }> = ({ n, f }) => {
  const kIn = (f - n.a) / 7, kOut = (n.b - f) / 5;
  const s = popIn(kIn) * (kOut < 1 ? 0.85 + 0.15 * Math.max(0, kOut) : 1);
  const o = Math.min(1, kIn * 3, Math.max(0, kOut));
  const T = n.big ? 84 : 60, S = n.big ? 46 : 40;
  const w = Math.max(textW(n.title, T), n.sub ? textW(n.sub, S) : 0) + 64;
  const h = T * 1.15 + (n.sub ? S * 1.2 : 0) + 34;
  // arrow from the tag's nearest edge to the projected anchor
  let arrow: React.ReactNode = null;
  if (n.anchor) {
    const t = f / FPS, p = typeof n.anchor === "function" ? n.anchor(t) : n.anchor, q = project(n.scene, f, p);
    if (q) {
      const [tx, ty] = q, dx = tx - n.x, dy = ty - n.y;
      // start on the tag border along the line to the tip
      const sc = Math.min(Math.abs((w / 2 + 6) / (dx || 1e-6)), Math.abs((h / 2 + 6) / (dy || 1e-6)));
      const sx = n.x + dx * sc, sy = n.y + dy * sc;
      const L = Math.hypot(tx - sx, ty - sy);
      if (L > 40) {
        const ux = (tx - sx) / L, uy = (ty - sy) / L;
        const ex = tx - ux * 26, ey = ty - uy * 26; // stop short of the object
        const bend = Math.min(120, L * 0.25), mx = (sx + ex) / 2 - uy * bend, my = (sy + ey) / 2 + ux * bend;
        const draw = Math.min(1, Math.max(0, (f - n.a - 3) / 8));
        const len = L * 1.15;
        // head direction: tangent at the end of the quadratic curve
        const hx = ex - mx, hy = ey - my, hl = Math.hypot(hx, hy) || 1, ax = hx / hl, ay = hy / hl, HL = 34;
        const head = `M ${ex - ax * HL - ay * HL * 0.6} ${ey - ay * HL + ax * HL * 0.6} L ${ex} ${ey} L ${ex - ax * HL + ay * HL * 0.6} ${ey - ay * HL - ax * HL * 0.6}`;
        const path = `M ${sx} ${sy} Q ${mx} ${my} ${ex} ${ey}`;
        arrow = (
          <svg width={1080} height={1920} style={{ position: "absolute", left: 0, top: 0, opacity: o }}>
            <path d={path} stroke={PAPER} strokeWidth={17} fill="none" strokeLinecap="round" strokeDasharray={len} strokeDashoffset={len * (1 - draw)} />
            <path d={path} stroke={INK} strokeWidth={8} fill="none" strokeLinecap="round" strokeDasharray={len} strokeDashoffset={len * (1 - draw)} />
            {draw >= 1 && <path d={head} stroke={PAPER} strokeWidth={17} fill="none" strokeLinecap="round" strokeLinejoin="round" />}
            {draw >= 1 && <path d={head} stroke={INK} strokeWidth={8} fill="none" strokeLinecap="round" strokeLinejoin="round" />}
          </svg>
        );
      }
    }
  }
  return (
    <>
      {arrow}
      <div style={{
        position: "absolute", left: n.x - w / 2, top: n.y - h / 2, width: w, height: h, boxSizing: "border-box",
        transform: `rotate(${n.tilt ?? 0}deg) scale(${s})`, opacity: o,
        background: PAPER, border: `7px solid ${INK}`, borderRadius: 22, boxShadow: `6px 8px 0 rgba(36,23,38,0.35)`,
        display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
        fontFamily: FONT, color: INK, lineHeight: 1.05, whiteSpace: "nowrap",
      }}>
        <div style={{ fontSize: T, fontWeight: 700, borderBottom: n.big ? `7px solid ${ACCENT}` : undefined, paddingBottom: n.big ? 2 : 0 }}>{n.title}</div>
        {n.sub && <div style={{ fontSize: S, fontWeight: 700, opacity: 0.8, marginTop: 6 }}>{n.sub}</div>}
      </div>
    </>
  );
};

/** loads the hand-lettered face (Kalam Bold, SIL OFL) once before the first frame renders */
const useFont = () => {
  const [ready, setReady] = useState(false);
  const [h] = useState(() => delayRender("notes font"));
  useEffect(() => {
    const ff = new FontFace(FONT, `url(${staticFile("hindenburg/kalam-700.woff2")}) format("woff2")`, { weight: "700" });
    ff.load().then((x) => { (document.fonts as unknown as { add: (x: FontFace) => void }).add(x); setReady(true); continueRender(h); }).catch(() => { setReady(true); continueRender(h); });
  }, [h]);
  return ready;
};

export const Notes: React.FC = () => {
  const f = useCurrentFrame();
  const ready = useFont();
  if (!ready) return null;
  const live = NOTES.filter((n) => f >= n.a && f < n.b);
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", left: 0, top: 0, width: 1080, height: 1920, transformOrigin: "0 0" }}>
        {live.map((n, i) => <Tag key={i} n={n} f={f} />)}
      </div>
    </AbsoluteFill>
  );
};
