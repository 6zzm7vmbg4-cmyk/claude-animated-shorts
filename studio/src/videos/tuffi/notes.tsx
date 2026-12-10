// On-screen notes: hand-lettered paper tags with the hard facts (year, temperatures, sizes, names) and arrows that
// point at the thing they name. Every note is tied to a word of the voice-over like the rest of the timeline, and
// an arrow's tip is a WORLD point projected through the same camera the shot uses (camAt), so it sticks to the
// object while the camera glides. Layout is in the 1080x1920 design frame and scales with the output.
import React, { useEffect, useState } from "react";
import * as THREE from "three";
import { AbsoluteFill, continueRender, delayRender, staticFile, useCurrentFrame } from "remotion";
import {
  FPS, SID, SHOTS, Scene, TOTAL, V3, WF, W, camAt, D0, RAIL_Y, CAR_Y, MUD, DESK, WAGON, MATT, CRATE, TC, carToWorld, tuffiLocalX, CAR_STOP_X, CAR_W,
} from "./story";

const INK = "#241726", PAPER = "#fff3d6", ACCENT = "#c0392b";
const FONT = "TuffiHand";

type Note = {
  scene: Scene; a: number; b: number; // frames
  title: string; sub?: string;
  x: number; y: number; tilt?: number; // tag centre in the 1080x1920 frame, tilt in degrees
  big?: boolean; // a date / title card: larger, red underline
  anchor?: V3 | ((t: number) => V3); // world point the arrow points at
};

const end = (s: Scene) => SHOTS[SID[s] - 1].b;
const on = (i: number) => WF(i) - 2;
const hole = (): V3 => { const p = carToWorld(TC + 8, [tuffiLocalX(TC), 1.2, -CAR_W / 2]); return [CAR_STOP_X + tuffiLocalX(TC), p[1], p[2]]; };
const wadeX = (t: number) => MUD[0] + 0.4 + 0.75 * (t - (W(139) - 1.5));

const NOTES: Note[] = [
  // hook
  { scene: "hook", a: on(1), b: on(9) - 1, title: "WUPPERTAL, 1950", sub: "21 July", x: 360, y: 300, tilt: -4, big: true },
  { scene: "hook", a: on(9), b: SHOTS[SID.hook - 1].b - 1, title: "≈ 10 m", sub: "down to the river", x: 330, y: 1500, tilt: 3, big: true },
  // establishing
  { scene: "est", a: on(17) + 2, b: on(19) - 1, title: "WUPPERTAL", sub: "Germany", x: 330, y: 300, tilt: -3 },
  { scene: "est", a: on(19), b: on(21) - 4, title: "SCHWEBEBAHN", sub: "hanging railway · since 1901", x: 540, y: 330, tilt: 2, big: true },
  { scene: "est", a: on(24), b: end("est") - 1, title: "≈ 12 m above the water", x: 560, y: 1520, tilt: -2, anchor: [-17, RAIL_Y + 0.2, -1.2] },
  // circus
  { scene: "circus", a: on(33), b: on(37) - 1, title: "CIRCUS ALTHOFF", sub: "on tour in Wuppertal", x: 600, y: 330, tilt: -3, anchor: [WAGON[0] + 0.5, WAGON[1] + 3.1, WAGON[2] - 1.1] },
  { scene: "circus", a: on(38), b: end("circus") - 1, title: "Franz Althoff", sub: "circus director", x: 560, y: 330, tilt: 3, anchor: [-53.0, D0 + 2.2, 14.9] },
  // tuffi
  { scene: "tuffi", a: on(48), b: on(54) - 4, title: "TUFFI", sub: "a 4-year-old elephant", x: 560, y: 340, tilt: -2, big: true },
  { scene: "tuffi", a: on(56), b: end("tuffi") - 1, title: "ride approved", sub: "by a city official", x: 560, y: 360, tilt: 2 },
  // board, sway
  { scene: "board", a: on(58), b: end("board") - 1, title: "press + photographers", x: 540, y: 330, tilt: -2 },
  { scene: "sway", a: on(67), b: on(72) - 4, title: "ALTER MARKT", sub: "station, Barmen", x: 380, y: 330, tilt: -3, anchor: [-70, CAR_Y + 4.5, 0] },
  // crash
  { scene: "crash", a: on(87), b: on(91) - 1, title: "≈ 2 minutes", sub: "after leaving the station", x: 540, y: 330, tilt: -3, big: true },
  { scene: "crash", a: on(91) + 3, b: end("crash") - 1, title: "Alter Markt → Adlerbrücke", sub: "between two stations", x: 540, y: 330, tilt: 2 },
  // after
  { scene: "lucky", a: on(107), b: end("lucky") - 1, title: "soft mud", sub: "no rocks at this spot", x: 560, y: 380, tilt: 3, anchor: [MUD[0] + 1.6, 0.3, MUD[2] - 0.6] },
  { scene: "photog", a: on(111), b: end("photog") - 1, title: "the photographers", sub: "all still on board", x: 560, y: 1480, tilt: -2, anchor: hole },
  { scene: "montage", a: on(125), b: end("montage") - 1, title: "PHOTOMONTAGE", sub: "no photo of the jump exists", x: 540, y: 340, tilt: -3, big: true },
  { scene: "physics", a: on(128) + 4, b: on(132) - 4, title: "slow stop = small force", sub: "F = m · Δv / Δt", x: 540, y: 330, tilt: 2 },
  { scene: "physics", a: on(134), b: end("physics") - 1, title: "soft: slow stop", x: 330, y: 420, tilt: -3, anchor: [MATT[0] - 0.4, D0 + 0.4, MATT[2]] },
  { scene: "physics", a: on(137), b: end("physics") - 1, title: "hard: instant stop", x: 760, y: 1560, tilt: 3, anchor: [MATT[0] + 0.05, D0 + 0.15, MATT[2] - 1.05] },
  { scene: "wade", a: on(144), b: end("wade") - 1, title: "a small scratch", sub: "(on her bottom)", x: 360, y: 380, tilt: -3, anchor: (t) => [wadeX(t) - 1.05, 1.15, MUD[2] - 0.2] },
  { scene: "hurt", a: on(149), b: end("hurt") - 1, title: "minor injuries", sub: "2 journalists + 1 passenger", x: 540, y: 340, tilt: 2 },
  { scene: "fined", a: on(156), b: on(158) - 1, title: "circus director", x: 330, y: 380, tilt: -3, anchor: [-52.8, D0 + 2.2, 15.7] },
  { scene: "fined", a: on(159), b: on(165) - 1, title: "official", sub: "who approved the ride", x: 720, y: 380, tilt: 3, anchor: [-51.4, D0 + 2.0, 15.5] },
  { scene: "fined", a: on(165), b: end("fined") - 1, title: "FINED", sub: "450 Deutsche Mark", x: 540, y: 340, tilt: -2, big: true },
  { scene: "later", a: on(168), b: end("later") - 1, title: "until 1989", sub: "still performing", x: 540, y: 330, tilt: -3, big: true },
  { scene: "milk", a: on(173), b: end("milk") - 1, title: "\"Tuffi\" milk", sub: "a Wuppertal dairy brand", x: 540, y: 360, tilt: 2, anchor: [CRATE[0] - 0.15, D0 + 0.7, CRATE[2]] },
  { scene: "dives", a: on(181), b: WF(184) + 18, title: "tuffi (Italian)", sub: "= dives", x: 540, y: 360, tilt: -3, big: true },
  { scene: "dives", a: WF(184) + 20, b: TOTAL, title: "Tuffi's Jump", sub: "Wuppertal · 21 July 1950", x: 540, y: 340, tilt: -2, big: true },
];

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
    const ff = new FontFace(FONT, `url(${staticFile("molasses/kalam-700.woff2")}) format("woff2")`, { weight: "700" });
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
