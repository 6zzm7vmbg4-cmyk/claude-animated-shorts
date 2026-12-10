// On-screen notes: hand-lettered paper tags with the hard facts (year, temperatures, sizes, names) and arrows that
// point at the thing they name. Every note is tied to a word of the voice-over like the rest of the timeline, and
// an arrow's tip is a WORLD point projected through the same camera the shot uses (camAt), so it sticks to the
// object while the camera glides. Layout is in the 1080x1920 design frame and scales with the output.
import React, { useEffect, useState } from "react";
import * as THREE from "three";
import { AbsoluteFill, continueRender, delayRender, staticFile, useCurrentFrame } from "remotion";
import { FPS, SID, SHOTS, Scene, TOTAL, V3, WF, camAt, XS, PIT, CLOCK, FREEZER, WATER_Y, CHARTER, rubbleH, BEACH } from "./story";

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
const GZ = PIT.z1 + PIT.wt / 2;

const NOTES: Note[] = [
  { scene: "hook", a: on(1), b: on(9) - 1, title: "COLOGNE, 2009", sub: "3 March", x: 330, y: 300, tilt: -4, big: true },
  { scene: "hook", a: on(9), b: end("hook") - 1, title: "Historical Archive", sub: "of the City of Cologne", x: 560, y: 320, tilt: 3 },
  { scene: "est", a: on(16), b: on(23) - 4, title: "Severinstraße", sub: "Cologne old town", x: 330, y: 300, tilt: -3, anchor: [0, 22, 14] },
  { scene: "est", a: on(23), b: end("est") - 1, title: "≈ 30 km of shelves", sub: "oldest record: from 922", x: 560, y: 330, tilt: 2 },
  { scene: "pit", a: on(28), b: on(34) - 1, title: "new underground line", sub: "Nord-Süd Stadtbahn", x: 560, y: 300, tilt: -2 },
  { scene: "pit", a: on(34), b: end("pit") - 1, title: "27 m deep", x: 330, y: 330, tilt: -3, big: true, anchor: [7, -26, 0.5] },
  { scene: "section", a: on(38), b: on(43) - 1, title: "diaphragm wall", sub: "concrete, deeper than the pit", x: 380, y: 300, tilt: -3, anchor: [XS, -15, GZ] },
  { scene: "section", a: on(41), b: on(46) - 4, title: "GROUNDWATER", x: 720, y: 1600, tilt: 3, anchor: [XS, -17, 8] },
  { scene: "section", a: on(47), b: on(58) - 4, title: "a flaw, 26–30 m down", sub: "the wall has a gap", x: 540, y: 330, tilt: 2, anchor: [XS, -26.3, GZ + 0.2] },
  { scene: "section", a: on(58), b: on(63) - 2, title: "sand washed out", sub: "a hollow under the street", x: 560, y: 300, tilt: -2, anchor: [XS, -16, 6] },
  { scene: "section", a: on(64), b: end("section") - 1, title: "the archive", sub: "now standing on nothing", x: 600, y: 300, tilt: 3, anchor: [XS, -10, 14] },
  { scene: "warn", a: on(74), b: end("warn") - 1, title: "staff + visitors", sub: "all got out in time", x: 560, y: 330, tilt: -3 },
  { scene: "fall", a: on(80), b: on(84) - 4, title: "13:58", x: 330, y: 330, tilt: -3, big: true, anchor: [CLOCK[0], CLOCK[1] - 0.2, CLOCK[2] - 0.1] },
  { scene: "fall", a: on(92), b: end("fall") - 1, title: "two homes next door", x: 560, y: 330, tilt: 2 },
  { scene: "mourn", a: on(97), b: end("mourn") - 1, title: "2 dead", sub: "aged 17 and 24", x: 540, y: 360, tilt: -2, big: true },
  { scene: "sand", a: on(116), b: on(121) - 2, title: "water out", sub: "takes the sand along", x: 560, y: 330, tilt: 2 },
  { scene: "ww2", a: on(128), b: on(136) - 2, title: "1939–1945", sub: "survived the air raids", x: 540, y: 330, tilt: -3, big: true },
  { scene: "site", a: on(137), b: end("site") - 1, title: "railway building site", sub: "right next door", x: 560, y: 330, tilt: 2, anchor: [26, -2, -0.5] },
  { scene: "dig", a: on(143), b: on(146) - 3, title: "1,255,724", sub: "recovery units logged", x: 540, y: 330, tilt: -2, big: true },
  { scene: "dig", a: on(147), b: end("dig") - 1, title: "groundwater", sub: "in the pit", x: 640, y: 380, tilt: 3, anchor: [-6.2, WATER_Y + 0.1, -2.2] },
  { scene: "freeze", a: on(153), b: on(156) - 3, title: "−26 °C", sub: "wet paper, frozen", x: 360, y: 330, tilt: -3, big: true, anchor: [FREEZER[0] + 3, 1.6, FREEZER[2]] },
  { scene: "freeze", a: on(157), b: end("freeze") - 1, title: "freeze-drying", sub: "ice to vapour, no puddle", x: 560, y: 330, tilt: 2 },
  { scene: "restore", a: on(161), b: end("restore") - 1, title: "≈ 95 %", sub: "of the records recovered", x: 540, y: 330, tilt: -2, big: true },
  { scene: "court", a: on(166), b: end("court") - 1, title: "Cologne Regional Court", sub: "wall not built properly", x: 560, y: 330, tilt: 2, anchor: [-2, -3, PIT.z1] },
  { scene: "pay", a: on(173), b: end("pay") - 1, title: "€600 million", sub: "builders to the city", x: 540, y: 330, tilt: -3, big: true },
  { scene: "end", a: on(182), b: end("end") - 1, title: "3 March 2009", sub: "13:58", x: 330, y: 330, tilt: -3 },
  { scene: "finale", a: on(188), b: WF(195) + 10, title: "30–50 years", sub: "city estimate for restoring it all", x: 540, y: 330, tilt: 2 },
  { scene: "finale", a: WF(195) + 12, b: TOTAL, title: "Historical Archive of Cologne", sub: "collapsed 3 March 2009", x: 540, y: 330, tilt: -2, big: true },
];
void CHARTER; void rubbleH; void BEACH;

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
