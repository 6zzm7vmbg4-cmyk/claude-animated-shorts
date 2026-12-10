// On-screen notes: hand-lettered paper tags with the hard facts (year, temperatures, sizes, names) and arrows that
// point at the thing they name. Every note is tied to a word of the voice-over like the rest of the timeline, and
// an arrow's tip is a WORLD point projected through the same camera the shot uses (camAt), so it sticks to the
// object while the camera glides. Layout is in the 1080x1920 design frame and scales with the output.
import React, { useEffect, useState } from "react";
import * as THREE from "three";
import { AbsoluteFill, continueRender, delayRender, staticFile, useCurrentFrame } from "remotion";
import { FPS, SID, SHOTS, Scene, TOTAL, V3, WF, camAt, CR, TOP, ST, ATTIC, PARIS, JIB_GROUND, SPIRE, NT } from "./story";

const INK = "#241726", PAPER = "#fff3d6", ACCENT = "#c0392b";
const FONT = "DomHand";

type Note = {
  scene: Scene; a: number; b: number; // frames
  title: string; sub?: string;
  x: number; y: number; tilt?: number; // tag centre in the 1080x1920 frame, tilt in degrees
  big?: boolean; // a date / title card: larger, red underline
  anchor?: V3 | ((t: number) => V3); // world point the arrow points at
};

const end = (s: Scene) => SHOTS[SID[s] - 1].b;
const on = (i: number) => WF(i) - 2;

const CRANE: V3 = [CR[0] - 2, TOP + 8, CR[2] + 1];
const NOTES: Note[] = [
  // hook
  { scene: "hook", a: on(1), b: on(13) - 1, title: "COLOGNE", sub: "c. 1473 – 1868", x: 330, y: 300, tilt: -4, big: true },
  { scene: "hook", a: on(14), b: end("hook") - 1, title: "the cathedral crane", sub: "wood, on the south tower", x: 520, y: 1480, tilt: 3, anchor: CRANE },
  // 1248
  { scene: "found", a: on(20), b: on(27) - 1, title: "1248", sub: "building begins", x: 300, y: 300, tilt: -4, big: true },
  { scene: "found", a: on(28), b: end("found") - 1, title: "Shrine of the Three Kings", sub: "brought to Cologne in 1164", x: 540, y: 1520, tilt: 2, anchor: [101.5, 1.6, 27.7] },
  // the climb
  { scene: "climb", a: on(35), b: on(42) - 3, title: "SOUTH TOWER", x: 640, y: 380, tilt: 3, anchor: [ST[0] - 8, 30, ST[2] + 11] },
  { scene: "climb", a: on(42), b: end("climb") - 1, title: "treadwheel", sub: "people walk it to lift stone", x: 560, y: 360, tilt: -3, anchor: (t) => [ST[0] - 0.4, TOP + 5.6, ST[2] + 3.2] },
  // stops
  { scene: "stop", a: on(48), b: end("stop") - 1, title: "c. 1473", sub: "work stops", x: 330, y: 320, tilt: -3, big: true },
  { scene: "stuck", a: on(59), b: on(61) - 1, title: "≈ 56 m", sub: "(184 ft)", x: 620, y: 480, tilt: 3, big: true, anchor: [ST[0], TOP + 0.5, ST[2]] },
  { scene: "stuck", a: on(62), b: end("stuck") - 1, title: "still there", x: 360, y: 360, tilt: -3, anchor: CRANE },
  // the centuries
  { scene: "years1", a: on(65) + 2, b: end("years1") - 2, title: "1573", x: 330, y: 300, tilt: -3, big: true },
  { scene: "years2", a: on(68) + 2, b: end("years2") - 1, title: "1773", sub: "still waiting", x: 360, y: 300, tilt: 3, big: true },
  // 1816
  { scene: "inspect", a: on(71), b: on(79) - 4, title: "1816", sub: "Cologne is now Prussian", x: 330, y: 300, tilt: -3, big: true },
  { scene: "inspect", a: on(80), b: end("inspect") - 1, title: "ROTTEN", sub: "and shifted out of place", x: 560, y: 380, tilt: 3, anchor: [9.4, TOP + 2.2, 21.8] },
  { scene: "jibdown", a: on(83), b: end("jibdown") - 1, title: "the jib", sub: "German: Schnabel, \"beak\"", x: 560, y: 1320, tilt: -2 },
  { scene: "furious", a: on(92), b: end("furious") - 1, title: "protests", sub: "\"our crane!\"", x: 560, y: 330, tilt: 2 },
  { scene: "newjib", a: on(98), b: on(103) - 4, title: "NEW JIB", sub: "paid from an old mayor's will", x: 540, y: 330, tilt: -3, anchor: [CR[0] - 8, TOP + 9.5, CR[2] + 6] },
  { scene: "newjib", a: on(105), b: end("newjib") - 1, title: "builders on site: 0", x: 560, y: 330, tilt: 2 },
  // the bookmark
  { scene: "bookmark", a: on(118), b: end("bookmark") - 1, title: "not finished", sub: "just paused", x: 540, y: 330, tilt: -2, big: true },
  // the plans
  { scene: "attic", a: on(126), b: end("attic") - 1, title: "Darmstadt, 1814", sub: "the medieval facade plan (left half)", x: 540, y: 330, tilt: -3 },
  { scene: "paris", a: on(134), b: end("paris") - 1, title: "Paris", sub: "the right half", x: 400, y: 330, tilt: 3 },
  // the restart and the end of the crane
  { scene: "restart", a: on(139), b: end("restart") - 1, title: "1842", sub: "building resumes", x: 330, y: 300, tilt: -3, big: true },
  { scene: "dismantle", a: on(146), b: end("dismantle") - 1, title: "1868", sub: "the crane comes down", x: 330, y: 300, tilt: 3, big: true },
  { scene: "souvenir", a: on(155), b: end("souvenir") - 1, title: "crane wood", sub: "souvenirs for proud citizens", x: 540, y: 330, tilt: -2, anchor: [-15.85, 1.3, 41.5] },
  // 1880
  { scene: "done", a: on(159), b: on(167) - 1, title: "1880", sub: "finished", x: 330, y: 300, tilt: -3, big: true },
  { scene: "done", a: on(167), b: end("done") - 1, title: "1248 → 1880", sub: "632 years", x: 560, y: 330, tilt: 2 },
  { scene: "tallest", a: on(172), b: end("tallest") - 1, title: "157 m", sub: "(515 ft)", x: 620, y: 520, tilt: 3, big: true, anchor: [ST[0], SPIRE - 1, ST[2]] },
  { scene: "four", a: on(178), b: end("four") - 1, title: "1884: Washington Monument", sub: "169 m", x: 540, y: 330, tilt: -2 },
  { scene: "end", a: WF(185) + 10, b: TOTAL, title: "Cologne Cathedral", sub: "the crane: c. 1473 – 1868", x: 540, y: 330, tilt: -2, big: true },
];
void ATTIC; void PARIS; void JIB_GROUND; void NT;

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
