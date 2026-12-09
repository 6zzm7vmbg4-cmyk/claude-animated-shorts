// On-screen notes: hand-lettered paper tags with the hard facts (year, temperatures, sizes, names) and arrows that
// point at the thing they name. Every note is tied to a word of the voice-over like the rest of the timeline, and
// an arrow's tip is a WORLD point projected through the same camera the shot uses (camAt), so it sticks to the
// object while the camera glides. Layout is in the 1080x1920 design frame and scales with the output.
import React, { useEffect, useState } from "react";
import * as THREE from "three";
import { AbsoluteFill, continueRender, delayRender, staticFile, useCurrentFrame } from "remotion";
import {
  FPS, SID, SHOTS, Scene, TOTAL, V3, WF, camAt, sAt, streetFront, Hf, CLOCK, SHED, SILL, TABLE, EL_Y,
} from "./story";

const INK = "#241726", PAPER = "#fff3d6", ACCENT = "#c0392b";
const FONT = "MolassesHand";

type Note = {
  scene: Scene; a: number; b: number; // frames
  title: string; sub?: string;
  x: number; y: number; tilt?: number; // tag centre in the 1080x1920 frame, tilt in degrees
  big?: boolean; // a date / title card: larger, red underline
  anchor?: V3 | ((t: number) => V3); // world point the arrow points at
};

const end = (s: Scene) => SHOTS[SID[s] - 1].b;
const on = (i: number) => WF(i) - 2;

const NOTES: Note[] = [
  // hook
  { scene: "hook", a: on(1), b: on(6) - 1, title: "BOSTON, 1919", sub: "15 January", x: 330, y: 300, tilt: -4, big: true },
  { scene: "hook", a: on(6), b: on(14) - 1, title: "≈ 25 ft (8 m) high", x: 690, y: 330, tilt: 3,
    anchor: (t) => [streetFront(sAt(SID.hook, t)) - 0.4, Hf(sAt(SID.hook, t)) * 1.1, 0] },
  { scene: "hook", a: on(14), b: end("hook") - 1, title: "35 mph", sub: "≈ 56 km/h", x: 330, y: 330, tilt: -3, big: true },
  // establishing
  { scene: "est", a: on(22), b: on(30) - 3, title: "NORTH END", sub: "Commercial Street", x: 320, y: 300, tilt: -3 },
  { scene: "est", a: on(31), b: on(36) - 1, title: "MOLASSES TANK", sub: "50 ft high · 90 ft wide", x: 560, y: 330, tilt: 2, anchor: [0, 10, -28] },
  { scene: "est", a: on(36), b: end("est") - 1, title: "2.3 million gallons", sub: "≈ 8.7 million litres", x: 540, y: 330, tilt: -2 },
  // built in a hurry
  { scene: "build", a: on(42), b: on(49) - 1, title: "1915", sub: "built in a hurry", x: 300, y: 300, tilt: -4, big: true },
  { scene: "build", a: on(49), b: end("build") - 1, title: "Water test:", sub: "only 6 inches filled", x: 560, y: 330, tilt: 3 },
  // leaks, brown paint
  { scene: "paint", a: on(57), b: on(65) - 4, title: "LEAK", sub: "molasses seeping out", x: 640, y: 420, tilt: 3, anchor: [0.6, 2.7, -14.1] },
  { scene: "paint", a: on(68), b: end("paint") - 1, title: "BROWN PAINT", sub: "hides the leaks", x: 560, y: 330, tilt: -3 },
  // the weather
  { scene: "cold", a: on(71) + 4, b: end("cold") - 4, title: "14 Jan: 2 °F", sub: "(−17 °C)", x: 330, y: 300, tilt: -3, big: true },
  { scene: "mild", a: on(76) + 4, b: end("mild") - 1, title: "15 Jan: ≈ 40 °F", sub: "(+4 °C)", x: 360, y: 300, tilt: 3, big: true },
  // groan, rivets, the clock
  { scene: "groan", a: on(90), b: end("groan") - 1, title: "RIVETS", sub: "popping out", x: 700, y: 360, tilt: 3, anchor: [0.2, 3.9, -14.2] },
  { scene: "burst", a: on(97), b: on(100) - 4, title: "12:40 pm", x: 330, y: 320, tilt: -3, big: true, anchor: [CLOCK[0], CLOCK[1], CLOCK[2] + 0.1] },
  // outrunning it
  { scene: "run", a: on(107), b: end("run") - 1, title: "wave ≈ 35 mph", sub: "a running person ≈ 15 mph", x: 560, y: 330, tilt: -2 },
  // heavy as a wall
  { scene: "shed", a: on(114), b: on(124) - 1, title: "MOLASSES", sub: "≈ 1.4 × as heavy as water", x: 540, y: 320, tilt: 2 },
  { scene: "shed", a: on(124), b: end("shed") - 1, title: "city paving shed", x: 640, y: 380, tilt: -3, anchor: [SHED[0] - 1, 3.0, SHED[2] + 2] },
  { scene: "el", a: on(131), b: end("el") - 1, title: "ATLANTIC AVE. ELEVATED", sub: "steel railway, bent", x: 540, y: 1180, tilt: 2, anchor: [9, EL_Y + 0.2, 0] },
  // cold syrup
  { scene: "frost", a: on(146), b: on(150) - 1, title: "honey", sub: "cold = thick", x: 620, y: 420, tilt: 3, anchor: [SILL[0], SILL[1] + 0.32, SILL[2]] },
  { scene: "frost", a: on(150), b: end("frost") - 1, title: "COLD SYRUP", sub: "≈ 4 × thicker", x: 560, y: 330, tilt: -3 },
  { scene: "stuck", a: on(170), b: end("stuck") - 1, title: "cleanup: weeks", sub: "87,000 work hours", x: 560, y: 330, tilt: 2 },
  // aftermath
  { scene: "memorial", a: on(174), b: end("memorial") - 1, title: "21 dead", sub: "≈ 150 injured", x: 540, y: 360, tilt: -2, big: true },
  { scene: "company", a: on(178), b: end("company") - 1, title: "U.S. Industrial Alcohol", sub: "owner of the tank", x: 560, y: 360, tilt: -3, anchor: [-21.2, 2.05, -17.2] },
  { scene: "court", a: on(182), b: end("court") - 1, title: "1925 ruling", sub: "company pays ≈ $628,000", x: 540, y: 360, tilt: 3 },
  { scene: "stamp", a: on(193), b: end("stamp") - 1, title: "ENGINEER'S SEAL", sub: "signed + stamped plans", x: 420, y: 1560, tilt: -3, anchor: [TABLE[0] + 0.12, 1.0, TABLE[2] - 0.05] },
  { scene: "summer", a: on(201), b: on(207) - 1, title: "decades later", x: 360, y: 320, tilt: -3 },
  { scene: "summer", a: WF(212) + 20, b: TOTAL, title: "The Great Molasses Flood", sub: "Boston · 15 January 1919", x: 540, y: 330, tilt: -2, big: true },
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
