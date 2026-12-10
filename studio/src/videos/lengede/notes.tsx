// On-screen notes: hand-lettered paper tags with the hard facts (year, temperatures, sizes, names) and arrows that
// point at the thing they name. Every note is tied to a word of the voice-over like the rest of the timeline, and
// an arrow's tip is a WORLD point projected through the same camera the shot uses (camAt), so it sticks to the
// object while the camera glides. Layout is in the 1080x1920 design frame and scales with the output.
import React, { useEffect, useState } from "react";
import * as THREE from "three";
import { AbsoluteFill, continueRender, delayRender, staticFile, useCurrentFrame } from "remotion";
import {
  FPS, SID, SHOTS, Scene, TOTAL, V3, WF, W, camAt, HEADFRAME, POND, CRACK, SHAFT_X, cageY, level, RIG, BORE_X, POCKET_ROOF, drillY,
  RESCUE_X, TUB, CHILE, clamp01,
} from "./story";

const INK = "#241726", PAPER = "#fff3d6", ACCENT = "#c0392b";
const FONT = "LengedeHand";

type Note = {
  scene: Scene; a: number; b: number; // frames
  title: string | ((f: number) => string); sub?: string;
  x: number; y: number; tilt?: number; // tag centre in the 1080x1920 frame, tilt in degrees
  big?: boolean; // a date / title card: larger, red underline
  anchor?: V3 | ((t: number) => V3); // world point the arrow points at
};

const end = (s: Scene) => SHOTS[SID[s] - 1].b;
const on = (i: number) => WF(i) - 2;
const rescued = (f: number) => 1 + Math.floor(10 * clamp01((f / FPS - W(161) + 0.3) / (W(169) - W(161))));

const NOTES: Note[] = [
  // hook
  { scene: "hook", a: on(1), b: on(11) - 4, title: "LENGEDE, 1963", sub: "West Germany", x: 330, y: 300, tilt: -4, big: true },
  { scene: "hook", a: on(13), b: end("hook") - 1, title: "capsule: 38.5 cm wide", x: 600, y: 360, tilt: 3, anchor: [RESCUE_X + 0.2, -10.2, 0] },
  // establishing
  { scene: "est", a: on(19) + 4, b: on(27) - 4, title: "MATHILDE SHAFT", sub: "iron-ore mine, Lengede-Broistedt", x: 560, y: 330, tilt: -2, anchor: [HEADFRAME[0], 27, HEADFRAME[2]] },
  { scene: "est", a: on(27), b: end("est") - 1, title: "SETTLING POND", sub: "(Klärteich) on top of the mine", x: 560, y: 330, tilt: 3, anchor: [(POND.x0 + POND.x1) / 2, -0.4, -4] },
  // the break
  { scene: "brk", a: on(34) + 4, b: end("brk") - 1, title: "24 Oct 1963", sub: "≈ 8 pm", x: 360, y: 300, tilt: -3, big: true },
  { scene: "pour", a: on(45), b: on(52) - 1, title: "≈ 500,000 m³", sub: "of water and mud", x: 560, y: 320, tilt: 2, anchor: [(CRACK.x0 + CRACK.x1) / 2 + 1.4, -18, 0] },
  { scene: "pour", a: on(52) + 6, b: end("pour") - 1, title: "the galleries", sub: "deep below", x: 560, y: 380, tilt: -2, anchor: [-36, -67.5, -1] },
  // the men
  { scene: "men", a: on(57), b: on(63) - 1, title: "129 men below", x: 540, y: 320, tilt: -3, big: true },
  { scene: "men", a: on(63), b: end("men") - 1, title: "79 escape", sub: "in the first hours", x: 600, y: 330, tilt: 2, anchor: (t) => [SHAFT_X, cageY(t) + 2.0, -1.9] },
  { scene: "old", a: on(66) + 2, b: on(70) - 1, title: "21 men", sub: "climb to the old workings", x: 540, y: 320, tilt: -2 },
  { scene: "old", a: on(70), b: end("old") - 1, title: "ALTER MANN", sub: "“the Old Man”", x: 560, y: 340, tilt: 3, big: true },
  { scene: "why", a: on(82), b: end("why") - 1, title: "WATER", x: 330, y: 1450, tilt: -3, anchor: (t) => [57.2, level(13 + 1.5 * (t - W(79))) - 0.2, -1] },
  // the analogy
  { scene: "tub", a: on(94), b: end("tub") - 1, title: "AIR", sub: "trapped in the glass", x: 760, y: 420, tilt: 3, anchor: [TUB[0] + 0.012, 0.37, 0] },
  { scene: "pocket", a: on(98), b: end("pocket") - 1, title: "AIR POCKET", sub: "water can’t get in", x: 560, y: 330, tilt: -2, anchor: [61.4, -55.9, -0.5] },
  // ten days later
  { scene: "wait", a: on(105) + 4, b: end("wait") - 1, title: "DAY 10", sub: "3 November 1963", x: 360, y: 300, tilt: -3, big: true },
  { scene: "drill", a: on(124), b: on(128) - 4, title: "borehole", sub: "≈ 60 m deep", x: 760, y: 360, tilt: 3, anchor: (t) => [BORE_X, Math.max(drillY(t), POCKET_ROOF - 0.4) + 0.4, 0] },
  { scene: "drill", a: on(129), b: end("drill") - 1, title: "KNOCK SIGNALS", sub: "from below!", x: 380, y: 330, tilt: -3 },
  { scene: "tea", a: on(133), b: end("tea") - 1, title: "first contact", sub: "after 10 days", x: 360, y: 330, tilt: -2 },
  // the capsule
  { scene: "bomb", a: on(143), b: on(145) - 4, title: "DAHLBUSCH BOMB", sub: "rescue capsule (1955)", x: 380, y: 330, tilt: -3, anchor: [RIG[0] - 0.15, 2.6, RIG[2]] },
  { scene: "bomb", a: on(146), b: end("bomb") - 1, title: "38.5 cm wide", sub: "2.5 m long", x: 360, y: 360, tilt: 3, big: true, anchor: [RIG[0] - 0.18, 1.6, RIG[2]] },
  // the rescue
  { scene: "ride", a: on(151) + 2, b: end("ride") - 1, title: "7 Nov 1963", sub: "two weeks in the dark", x: 360, y: 300, tilt: -3, big: true },
  { scene: "crowd", a: on(161), b: on(167) - 1, title: (f) => `rescued: ${rescued(f)} of 11`, x: 400, y: 320, tilt: -2, big: true },
  { scene: "crowd", a: on(167), b: end("crowd") - 1, title: "449 reporters", sub: "live on radio and TV", x: 560, y: 320, tilt: 3 },
  { scene: "lamps", a: on(170) + 4, b: end("lamps") - 1, title: "29 miners died", sub: "Lengede, 1963", x: 540, y: 330, tilt: -2, big: true },
  // Chile
  { scene: "chile", a: on(175) + 4, b: on(180) - 1, title: "CHILE, 2010", x: 360, y: 300, tilt: -3, big: true },
  { scene: "chile", a: on(180), b: on(185) - 1, title: "33 miners", sub: "the “Fénix” capsule", x: 560, y: 330, tilt: 2, anchor: [CHILE[0] - 0.3, 2.2, CHILE[2]] },
  { scene: "chile", a: WF(189) + 6, b: TOTAL, title: "The Miracle of Lengede", sub: "Lower Saxony · 1963", x: 540, y: 330, tilt: -2, big: true },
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

const Tag: React.FC<{ n: Note; f: number }> = ({ n: n0, f }) => {
  const n = { ...n0, title: typeof n0.title === "function" ? n0.title(f) : n0.title };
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
    const ff = new FontFace(FONT, `url(${staticFile("lengede/kalam-700.woff2")}) format("woff2")`, { weight: "700" });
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
