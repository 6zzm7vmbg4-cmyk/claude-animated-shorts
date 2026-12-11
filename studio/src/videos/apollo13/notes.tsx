// On-screen notes: hand-lettered paper tags with the hard facts (year, temperatures, sizes, names) and arrows that
// point at the thing they name. Every note is tied to a word of the voice-over like the rest of the timeline, and
// an arrow's tip is a WORLD point projected through the same camera the shot uses (camAt), so it sticks to the
// object while the camera glides. Layout is in the 1080x1920 design frame and scales with the output.
import React, { useEffect, useState } from "react";
import * as THREE from "three";
import { AbsoluteFill, continueRender, delayRender, staticFile, useCurrentFrame } from "remotion";
import {
  FPS, SID, SHOTS, Scene, TOTAL, V3, WF, camAt, BAY, EARTH, MOON, LAMP, SOCKET, MAILBOX, T0, cab,
} from "./story";

const INK = "#241726", PAPER = "#fff3d6", ACCENT = "#c0392b";
const FONT = "ApolloHand";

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
  { scene: "sock", a: on(7), b: end("sock") - 1, title: "a sock.", x: 760, y: 560, tilt: 4, anchor: (t) => cab(-0.2 + 0.03 * Math.sin(t * 1.3), 1.78, -0.3) },
  { scene: "est", a: on(9), b: on(11) - 2, title: "APRIL 1970", x: 340, y: 1560, tilt: -4, big: true },
  { scene: "est", a: on(11), b: end("est") - 1, title: "APOLLO 13", sub: "≈ 200,000 miles from Earth", x: 560, y: 1560, tilt: 2, anchor: [1.0, -0.8, 0.5] },
  { scene: "est", a: on(15), b: end("est") - 1, title: "the Moon", x: 300, y: 300, tilt: -3, anchor: [MOON[0] - 40, MOON[1] + 50, MOON[2] + 60] },
  { scene: "bang", a: on(21), b: end("bang") - 1, title: "OXYGEN TANK 2", sub: "exploded", x: 560, y: 330, tilt: -3, anchor: [BAY[0], BAY[1], BAY[2] + 0.2] },
  { scene: "problem", a: on(26), b: end("problem") - 1, title: "13 APRIL 1970", sub: "9:08 pm, Houston time", x: 540, y: 300, tilt: -3, big: true },
  { scene: "hide", a: on(37), b: on(41) - 2, title: "LUNAR MODULE", sub: "the moon lander", x: 560, y: 1460, tilt: 3, anchor: [6.3, -0.5, 1.0] },
  { scene: "hide", a: on(41), b: on(48) - 2, title: "built for 2 men", sub: "for 2 days", x: 560, y: 1460, tilt: -2 },
  { scene: "hide", a: on(48), b: end("hide") - 1, title: "the way home: 4 days", sub: "3 men", x: 540, y: 300, tilt: 2 },
  { scene: "hide", a: on(50), b: end("hide") - 1, title: "EARTH", x: 330, y: 1500, tilt: -3, anchor: [EARTH[0] + 40, EARTH[1] + 30, EARTH[2] + 40] },
  { scene: "cold", a: on(57), b: end("cold") - 1, title: "38 °F", sub: "≈ 3 °C inside", x: 330, y: 300, tilt: -3, big: true },
  { scene: "breath", a: on(74), b: end("breath") - 1, title: "CO\u2082 warning", x: 330, y: 330, tilt: -3, anchor: LAMP },
  { scene: "spare", a: on(77), b: on(87) - 2, title: "LiOH filter", sub: "from the command module", x: 560, y: 330, tilt: 2, anchor: cab(0.28, 1.12, -0.2) },
  { scene: "spare", a: on(88), b: end("spare") - 1, title: "plenty of spares", x: 540, y: 330, tilt: -2 },
  { scene: "square", a: on(92), b: on(94) - 2, title: "SQUARE", x: 330, y: 420, tilt: -4, big: true, anchor: cab(1.05, 1.42, -0.25) },
  { scene: "square", a: on(95), b: end("square") - 1, title: "ROUND", sub: "lunar module socket", x: 330, y: 420, tilt: 3, big: true, anchor: [SOCKET[0] - 0.05, SOCKET[1] + 0.14, SOCKET[2]] },
  { scene: "houston", a: on(99), b: end("houston") - 1, title: "MISSION CONTROL", sub: "Houston", x: 540, y: 300, tilt: -2 },
  { scene: "table", a: on(112), b: on(121) - 2, title: "Ed Smylie's team", sub: "only what's on board", x: 540, y: 300, tilt: -2 },
  { scene: "table", a: on(123), b: on(129) - 2, title: "flight-plan cover", x: 330, y: 380, tilt: -3, anchor: [T0[0] - 0.3, T0[1] + 1.05, T0[2]] },
  { scene: "table", a: on(131) + 4, b: end("table") - 1, title: "yes, a sock", x: 700, y: 420, tilt: 4, anchor: [T0[0] + 0.2, T0[1] + 1.02, T0[2] + 0.36] },
  { scene: "build", a: on(133), b: end("build") - 1, title: "“the mailbox”", sub: "built from radio instructions", x: 480, y: 330, tilt: -3, anchor: [MAILBOX[0] - 0.1, MAILBOX[1] + 0.15, MAILBOX[2]] },
  { scene: "splash", a: on(140), b: end("splash") - 1, title: "17 APRIL 1970", sub: "Pacific Ocean", x: 540, y: 1560, tilt: -3, big: true },
  { scene: "record", a: on(152), b: on(166) - 2, title: "400,171 km from Earth", sub: "farthest humans ever", x: 540, y: 300, tilt: -2 },
  { scene: "record", a: on(157), b: on(166) - 2, title: "1970 → 2026", sub: "until Artemis II", x: 560, y: 1500, tilt: 3 },
  { scene: "end", a: on(170) + 6, b: TOTAL, title: "APOLLO 13", sub: "11 – 17 April 1970", x: 540, y: 330, tilt: -2, big: true },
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
