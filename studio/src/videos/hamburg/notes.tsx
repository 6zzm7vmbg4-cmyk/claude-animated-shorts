// On-screen notes: hand-lettered paper tags with the hard facts (year, temperatures, sizes, names) and arrows that
// point at the thing they name. Every note is tied to a word of the voice-over like the rest of the timeline, and
// an arrow's tip is a WORLD point projected through the same camera the shot uses (camAt), so it sticks to the
// object while the camera glides. Layout is in the 1080x1920 design frame and scales with the output.
import React, { useEffect, useState } from "react";
import * as THREE from "three";
import { AbsoluteFill, continueRender, delayRender, staticFile, useCurrentFrame } from "remotion";
import { FPS, SID, SHOTS, Scene, TOTAL, V3, WF, camAt, HUT0, HUT_RIDGE, DIKE_H, TABLE_C, DESK, MAP_C, helisAt, BREACHES } from "./story";

const INK = "#241726", PAPER = "#fff3d6", ACCENT = "#c0392b";
const FONT = "HamburgHand";

type Note = {
  scene: Scene; a: number; b: number; // frames
  title: string; sub?: string;
  x: number; y: number; tilt?: number; // tag centre in the 1080x1920 frame, tilt in degrees
  big?: boolean; // a date / title card: larger, red underline
  anchor?: V3 | ((t: number) => V3); // world point the arrow points at
};

const end = (s: Scene) => SHOTS[SID[s] - 1].b;
const on = (i: number) => WF(i) - 2;

const H0 = HUT0, T = TABLE_C;
const NOTES: Note[] = [
  // hook
  { scene: "hook", a: on(0), b: end("hook") - 1, title: "HAMBURG, 1962", sub: "16-17 February", x: 330, y: 300, tilt: -4, big: true },
  { scene: "hook", a: on(9), b: end("hook") - 1, title: "≈ 100 km from the sea", x: 600, y: 1560, tilt: 3 },
  // establishing
  { scene: "est", a: on(13) + 4, b: on(18) - 4, title: "WILHELMSBURG", sub: "behind the Elbe dike", x: 560, y: 330, tilt: -3 },
  { scene: "est", a: on(20), b: end("est") - 1, title: "RIVER ELBE", sub: "storm surge", x: 600, y: 330, tilt: 2, anchor: [14, 3.8, -26] },
  // funnel
  { scene: "funnel", a: on(29), b: on(38) - 4, title: "ELBE", sub: "model on the sand table", x: 330, y: 300, tilt: -3 },
  { scene: "funnel", a: on(34), b: on(38) - 4, title: "NORTH SEA", sub: "wide", x: 300, y: 1560, tilt: -3, anchor: [T[0] - 1.5, T[1] + 0.1, T[2] + 0.3] },
  { scene: "funnel", a: on(38) + 2, b: end("funnel") - 1, title: "HAMBURG", sub: "narrow", x: 540, y: 330, tilt: 3, anchor: [T[0] + 2.0, T[1] + 0.25, T[2]] },
  { scene: "funnel", a: on(46), b: end("funnel") - 1, title: "water piles up", x: 520, y: 1600, tilt: -2 },
  // huts
  { scene: "huts", a: on(52), b: on(60) - 4, title: "garden hut", sub: "post-war home", x: 330, y: 330, tilt: -3, anchor: [H0[0] - 1, 2.0, H0[2] + 1.7] },
  { scene: "huts", a: on(61), b: end("huts") - 1, title: "DIKE", sub: "≈ 5.7 m high", x: 700, y: 330, tilt: 3, anchor: [-2, DIKE_H + 0.3, -6.5] },
  // night
  { scene: "night", a: on(64) + 4, b: end("night") - 1, title: "Friday, 16 Feb", sub: "night", x: 330, y: 320, tilt: -3, big: true },
  // spill + break
  { scene: "spill", a: on(73), b: end("spill") - 1, title: "≈ midnight", x: 330, y: 330, tilt: -3, big: true },
  { scene: "break", a: on(86), b: end("break") - 1, title: "≈ 60 dike breaches", x: 540, y: 330, tilt: 2, big: true, anchor: [BREACHES[1], 2, -4] },
  // morning
  { scene: "morning", a: on(90), b: on(98) - 4, title: "1/6 of Hamburg", sub: "under water", x: 540, y: 330, tilt: -2, big: true },
  { scene: "morning", a: on(99), b: end("morning") - 1, title: "≈ 20,000 homeless", x: 560, y: 340, tilt: 3 },
  // Schmidt
  { scene: "schmidt", a: on(107), b: end("schmidt") - 1, title: "HELMUT SCHMIDT", sub: "police senator, 43", x: 560, y: 330, tilt: -3, anchor: [DESK[0], 2.05, DESK[2] - 0.45] },
  { scene: "lucky", a: on(112), b: end("lucky") - 1, title: "ex-defence expert", sub: "in parliament (Bonn)", x: 560, y: 330, tilt: 3 },
  { scene: "unlucky", a: on(118), b: end("unlucky") - 1, title: "Basic Law (1949):", sub: "no army at home", x: 540, y: 330, tilt: -3, anchor: [DESK[0] - 0.35, 0.82, DESK[2] + 0.45] },
  { scene: "calls", a: on(127), b: on(130) - 4, title: "Bundeswehr + NATO", sub: "helicopters, soldiers", x: 560, y: 330, tilt: -2 },
  { scene: "calls", a: on(131), b: end("calls") - 1, title: "\u201cI didn't look at", sub: "the Basic Law\u201d \u2014 H. Schmidt", x: 540, y: 340, tilt: 2 },
  // helicopters
  { scene: "heli", a: on(141), b: on(146) - 2, title: "≈ 100 helicopters", x: 520, y: 330, tilt: -2, big: true, anchor: (t) => { const h = helisAt(SID.heli, t)[0]; return [h.pos[0], h.pos[1] + 1.5, h.pos[2]]; } },
  { scene: "heli", a: on(146), b: end("heli") - 1, title: "> 1,100 rescued", x: 540, y: 330, tilt: 3, big: true },
  { scene: "angels", a: on(154), b: end("angels") - 1, title: "\u201cfliegende Engel\u201d", sub: "flying angels", x: 540, y: 1560, tilt: -3 },
  // memorial
  { scene: "memorial", a: on(157), b: end("memorial") - 1, title: "315 dead in Hamburg", sub: "222 in Wilhelmsburg", x: 540, y: 360, tilt: -2, big: true },
  // law
  { scene: "law", a: on(171), b: end("law") - 1, title: "1968", sub: "army may help in disasters", x: 540, y: 330, tilt: 2, big: true },
  // 1976
  { scene: "end", a: on(180), b: on(187) - 2, title: "3 January 1976", sub: "6.45 m \u2014 higher than 1962", x: 540, y: 330, tilt: -3, big: true },
  { scene: "end", a: on(189), b: WF(192) + 24, title: "new dikes", sub: "+ ≈ 1.5 m", x: 620, y: 360, tilt: 3, anchor: [-2, DIKE_H * 1.28 + 0.2, -6.6] },
  { scene: "end", a: WF(192) + 26, b: TOTAL, title: "The North Sea Flood", sub: "Hamburg \u00b7 16-17 February 1962", x: 540, y: 330, tilt: -2, big: true },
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
